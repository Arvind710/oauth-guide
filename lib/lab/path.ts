import type { LabGuide, LabOwner, LabStep, PathFilter } from "@/lib/schema/guide-v2";

/**
 * The reader's answers, by question ID (single-choice answers hold one
 * value), plus the derived `rating`: the strictest level among the options
 * chosen in the guide's rated question.
 */
export type Answers = Record<string, string[]>;

/** The answers each question starts with, with the rating derived. */
export function defaultAnswers(guide: LabGuide): Answers {
  return withRating(guide, Object.fromEntries(guide.questions.map((q) => [q.id, q.default])));
}

/** Add (or recompute) the derived rating. */
export function withRating(guide: LabGuide, answers: Answers): Answers {
  const r = guide.rating;
  if (!r) return answers;
  const order = r.levels.map((l) => l.value);
  const q = guide.questions.find((x) => x.id === r.question);
  let best = 0;
  for (const o of q?.options ?? [])
    if (answers[r.question]?.includes(o.value)) best = Math.max(best, order.indexOf(o.rating ?? order[0]));
  return { ...answers, rating: [order[best]] };
}

/** The values chosen in the rated question (usually scopes), in option order. */
export function scopesOf(guide: LabGuide, answers: Answers): string[] {
  const q = guide.scopeQuestion ?? guide.rating?.question;
  return q ? (answers[q] ?? []) : [];
}

/** The chosen options of the rated question, with their details. */
export function chosenScopes(guide: LabGuide, answers: Answers) {
  const id = guide.scopeQuestion ?? guide.rating?.question;
  const q = guide.questions.find((x) => x.id === id);
  return (q?.options ?? []).filter((o) => answers[q!.id]?.includes(o.value));
}

/** The answers in words: "Who will connect? Anyone (public launch) · …", plus the rating. */
export function describeAnswers(guide: LabGuide, a: Answers): string {
  const parts = guide.questions.map((q) => {
    const labels = q.options.filter((o) => a[q.id]?.includes(o.value)).map((o) => o.detail ?? o.label);
    return `${q.label} ${labels.length ? labels.join(", ") : "none"}`;
  });
  if (guide.rating && a.rating?.[0]) parts.push(`${guide.rating.label}: ${a.rating[0]}`);
  return parts.join(" · ");
}

export function applies(when: PathFilter | undefined, a: Answers): boolean {
  if (!when) return true;
  return Object.entries(when).every(([k, vs]) => (a[k] ?? []).some((v) => vs.includes(v)));
}

/** Why this combination of answers can't happen, if it can't (e.g. a personal Google account has no Internal option). */
export function invalidReason(guide: LabGuide, a: Answers): string | undefined {
  return guide.invalid.find((r) => applies(r.when, a))?.reason;
}

/** Keep only known questions and options; fill gaps with the defaults. Used for stored and posted answers. */
export function cleanAnswers(guide: LabGuide, raw: unknown): Answers {
  const base = defaultAnswers(guide);
  if (!raw || typeof raw !== "object") return base;
  const out: Answers = {};
  for (const q of guide.questions) {
    const v = (raw as Record<string, unknown>)[q.id];
    const ok = Array.isArray(v) ? v.filter((x): x is string => q.options.some((o) => o.value === x)) : null;
    out[q.id] =
      ok && (q.kind === "multi" || ok.length === 1) ? (q.kind === "single" ? ok.slice(0, 1) : ok) : base[q.id];
  }
  return withRating(guide, out);
}

interface Span {
  activeMin: [number, number];
  waitDays: [number, number];
}

export interface PathSummary {
  /** Critical path to the first working connection (core phases). */
  firstConnection: Span;
  /** Everything up to launch: core, parallel and launch phases. */
  launch: Span;
  /** Recurring work after launch. */
  ongoing: Span;
  steps: number;
  byOwner: Record<LabOwner, number>;
  /** Minutes of a person's or agent's hands-on time, low–high. */
  activeMin: [number, number];
  /** Minutes only you can spend (you-only steps). */
  youOnlyMin: [number, number];
  /** Calendar days spent waiting on someone else, low–high (waits in one phase run in sequence). */
  waitDays: [number, number];
  blockers: { stepId: string; title: string; what: string; fix: string }[];
}

export function stepsFor(guide: LabGuide, c: Answers) {
  return guide.phases
    .map((p) => ({ ...p, steps: p.steps.filter((s) => applies(s.when, c)) }))
    .filter((p) => p.steps.length > 0);
}

const add = (a: [number, number], b: readonly [number, number]): [number, number] => [a[0] + b[0], a[1] + b[1]];

export function summarize(guide: LabGuide, c: Answers): PathSummary {
  const phases = stepsFor(guide, c);
  const steps: LabStep[] = phases.flatMap((p) => p.steps);
  const span = (kinds: string[]): Span => {
    let activeMin: [number, number] = [0, 0];
    let waitDays: [number, number] = [0, 0];
    for (const p of phases)
      if (kinds.includes(p.kind))
        for (const s of p.steps) {
          activeMin = add(activeMin, s.time.activeMin);
          if (s.time.waitDays) waitDays = add(waitDays, s.time.waitDays);
        }
    return { activeMin, waitDays };
  };
  const byOwner = { "done-for-you": 0, "your-agent": 0, "you-only": 0, provider: 0, "customer-admin": 0 };
  let activeMin: [number, number] = [0, 0];
  let youOnlyMin: [number, number] = [0, 0];
  let waitDays: [number, number] = [0, 0];
  const blockers: PathSummary["blockers"] = [];
  for (const s of steps) {
    byOwner[s.owner]++;
    activeMin = add(activeMin, s.time.activeMin);
    if (s.owner === "you-only") youOnlyMin = add(youOnlyMin, s.time.activeMin);
    if (s.time.waitDays) waitDays = add(waitDays, s.time.waitDays);
    for (const p of s.pitfalls)
      if (p.blocker) blockers.push({ stepId: s.id, title: s.title, what: p.what, fix: p.fix });
  }
  return {
    firstConnection: span(["core"]),
    launch: span(["core", "parallel", "launch"]),
    ongoing: span(["ongoing"]),
    steps: steps.length,
    byOwner,
    activeMin,
    youOnlyMin,
    waitDays,
    blockers,
  };
}

/** Hours to one decimal below 10, whole hours above. */
const hours = (m: number) => (m < 600 ? Math.round((m / 60) * 10) / 10 : Math.round(m / 60));

export function fmtMinutes([lo, hi]: [number, number]): string {
  const f = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${hours(m)} h`);
  if (hi <= 1) return "under a minute";
  if (lo === hi) return f(lo);
  // Same unit on both ends reads better: "5–10 min", "1–4 h".
  if (hi < 60) return `${Math.round(lo)}–${Math.round(hi)} min`;
  if (lo >= 60) return `${hours(lo)}–${hours(hi)} h`;
  return `${f(lo)}–${f(hi)}`;
}

export function fmtDays([lo, hi]: [number, number]): string {
  if (hi === 0) return "no wait";
  const f = (d: number) => (d >= 14 ? `${Math.round(d / 7)} wk` : `${d} d`);
  if (lo === hi) return f(lo);
  if (hi >= 14 && lo >= 14) return `${Math.round(lo / 7)}–${Math.round(hi / 7)} wk`;
  if (hi < 14) return `${lo}–${hi} d`;
  return `${f(lo)}–${f(hi)}`;
}

/** The step to focus: the first on the path not marked done (undefined when all are done). */
export function currentStep(steps: ReadonlyArray<{ id: string }>, done: ReadonlyArray<string>): string | undefined {
  return steps.find((s) => !done.includes(s.id))?.id;
}

/** "About 1 hour" / "About 25 min": a rounded headline figure for a hands-on range. */
export function aboutMinutes([lo, hi]: [number, number]): string {
  const mid = (lo + hi) / 2;
  if (mid < 50) return `About ${Math.max(5, Math.round(mid / 5) * 5)} min`;
  const h = Math.round(mid / 60);
  return `About ${h} hour${h === 1 ? "" : "s"}`;
}

/** Waiting time spelled out for a headline: "5–14 weeks", "3–10 days". */
export function fmtDaysLong(d: [number, number]): string {
  return fmtDays(d)
    .replace(/ wk$/, " weeks")
    .replace(/ d$/, " days")
    .replace(/ wk–/, " weeks–")
    .replace(/ d–/, " days–");
}

export interface KeyFigure {
  value: string;
  note: string;
  /** The exact range behind a rounded value. */
  exact?: string;
  /** Most of the time behind it is estimated, not measured or stated by a source. */
  estimate?: boolean;
}

const isEstimate = (s: LabStep) => /^estimate/i.test(s.time.basis);

/**
 * Whether a figure rests mostly on estimates: over half of its upper-bound
 * time (waiting days if it has any, else hands-on minutes) comes from steps
 * whose time basis says "Estimate".
 */
function mostlyEstimated(steps: LabStep[], by: "wait" | "active"): boolean {
  const amount = (s: LabStep) => (by === "wait" ? (s.time.waitDays?.[1] ?? 0) : s.time.activeMin[1]);
  const total = steps.reduce((n, s) => n + amount(s), 0);
  if (total === 0) return false;
  return steps.filter(isEstimate).reduce((n, s) => n + amount(s), 0) / total > 0.5;
}

/** The three figures at the top of a guide: time to a first connection, time to launch, and the share only you can do. */
export function keyFigures(guide: LabGuide, c: Answers): KeyFigure[] {
  const sum = summarize(guide, c);
  const phases = stepsFor(guide, c);
  const of = (kinds: string[]) => phases.filter((p) => kinds.includes(p.kind)).flatMap((p) => p.steps);
  const first: KeyFigure = {
    value: aboutMinutes(sum.firstConnection.activeMin),
    note: "to your first working connection",
    exact: `${fmtMinutes(sum.firstConnection.activeMin)} hands-on, no waiting`,
    estimate: mostlyEstimated(of(["core"]), "active"),
  };
  const launchSteps = of(["core", "parallel", "launch"]);
  const as = guide.launch.as.labels[c[guide.launch.as.question]?.[0] ?? ""] ?? "";
  const launch: KeyFigure =
    guide.launch.none && guide.launch.noneWhen && applies(guide.launch.noneWhen, c)
      ? { ...guide.launch.none }
      : sum.launch.waitDays[1]
        ? {
            value: fmtDaysLong(sum.launch.waitDays),
            note: `to launch ${as}, mostly waiting on ${guide.provider}`,
            exact: `${fmtDays(sum.launch.waitDays)} waiting, plus ${fmtMinutes(sum.launch.activeMin)} of work`,
            estimate: mostlyEstimated(launchSteps, "wait"),
          }
        : {
            value: fmtMinutes(sum.launch.activeMin),
            note: `to launch ${as}; no ${guide.provider} review`,
            estimate: mostlyEstimated(launchSteps, "active"),
          };
  const you: KeyFigure = {
    value: `${sum.byOwner["you-only"]} of ${sum.steps} steps`,
    note: "need you; your agent and this page do the rest",
    exact: `${fmtMinutes(sum.youOnlyMin)} of your own time`,
  };
  return [first, launch, you];
}
