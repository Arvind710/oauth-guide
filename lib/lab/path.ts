import type { ACCOUNT_TYPES, AUDIENCES, LabGuide, LabOwner, LabStep, PathFilter, TIERS } from "@/lib/schema/guide-v2";

export interface PathChoice {
  account: (typeof ACCOUNT_TYPES)[number];
  audience: (typeof AUDIENCES)[number];
  tier: (typeof TIERS)[number];
}

export const DEFAULT_CHOICE: PathChoice = { account: "personal", audience: "public", tier: "restricted" };

/** Highest tier among the chosen scopes; non-sensitive when none are chosen. */
export function tierOf(guide: LabGuide, scopes: string[]): PathChoice["tier"] {
  const order = ["non-sensitive", "sensitive", "restricted"] as const;
  let best = 0;
  for (const s of guide.scopes) if (scopes.includes(s.scope)) best = Math.max(best, order.indexOf(s.tier));
  return order[best];
}

export function applies(when: PathFilter | undefined, c: PathChoice): boolean {
  if (!when) return true;
  return (
    (!when.account || when.account.includes(c.account)) &&
    (!when.audience || when.audience.includes(c.audience)) &&
    (!when.tier || when.tier.includes(c.tier))
  );
}

/** A personal account has no Internal path (GC7): the internal audience needs a Workspace. */
export function validChoice(c: PathChoice): { ok: true } | { ok: false; reason: string } {
  if (c.audience === "internal" && c.account === "personal")
    return {
      ok: false,
      reason: "Internal apps need a Google Workspace organisation; a personal account can't make the app internal.",
    };
  return { ok: true };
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

export function stepsFor(guide: LabGuide, c: PathChoice) {
  return guide.phases
    .map((p) => ({ ...p, steps: p.steps.filter((s) => applies(s.when, c)) }))
    .filter((p) => p.steps.length > 0);
}

const add = (a: [number, number], b: readonly [number, number]): [number, number] => [a[0] + b[0], a[1] + b[1]];

export function summarize(guide: LabGuide, c: PathChoice): PathSummary {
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
}

/** The three figures at the top of a guide: time to a first connection, time to launch, and the share only you can do. */
export function keyFigures(guide: LabGuide, c: PathChoice): KeyFigure[] {
  const sum = summarize(guide, c);
  const first: KeyFigure = {
    value: aboutMinutes(sum.firstConnection.activeMin),
    note: "to your first working connection",
    exact: `${fmtMinutes(sum.firstConnection.activeMin)} hands-on, no waiting`,
  };
  const launch: KeyFigure =
    c.audience === "testing"
      ? { value: "No review", note: "testers only: Google doesn't review the app" }
      : sum.launch.waitDays[1]
        ? {
            value: fmtDaysLong(sum.launch.waitDays),
            note: `to launch ${c.audience === "public" ? "publicly" : "to your organisation"}, mostly waiting on ${guide.provider}`,
            exact: `${fmtDays(sum.launch.waitDays)} waiting, plus ${fmtMinutes(sum.launch.activeMin)} of work`,
          }
        : {
            value: fmtMinutes(sum.launch.activeMin),
            note: `to launch ${c.audience === "public" ? "publicly" : "to your organisation"}; no ${guide.provider} review`,
          };
  const you: KeyFigure = {
    value: `${sum.byOwner["you-only"]} of ${sum.steps} steps`,
    note: "need you; your agent and this page do the rest",
    exact: `${fmtMinutes(sum.youOnlyMin)} of your own time`,
  };
  return [first, launch, you];
}
