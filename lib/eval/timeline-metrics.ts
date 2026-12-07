import { kindOf } from "@/lib/agent/priors";
import type { LabGuide, LabStep } from "@/lib/schema/guide-v2";

/**
 * Metrics for the timeline guide a run produces (eval.md §12, agent v2):
 * how close it comes to the tested guides on who does what, click-level
 * detail and where its times come from. For the gold set, a step-by-step
 * comparison with the tested guide of the same app.
 */

const stepsOf = (g: LabGuide) => g.phases.flatMap((p) => p.steps);

export interface TimelineMetrics {
  steps: number;
  owners: Record<string, number>;
  /** Share of steps the developer's agent or the page does. */
  agentShare: number;
  doneForYouShare: number;
  /** Share of console steps (yours or your agent's) with a "where" path, an Open link or an expected result. */
  detailShare: number;
  /** Where step times come from: a cited source, our measured runs, or an estimate. */
  timeBasis: { source: number; measured: number; estimate: number };
  blockers: number;
  pitfalls: number;
  code: boolean;
}

export function timelineMetrics(g: LabGuide): TimelineMetrics {
  const all = stepsOf(g);
  const owners: Record<string, number> = {};
  for (const s of all) owners[s.owner] = (owners[s.owner] ?? 0) + 1;
  const consoleSteps = all.filter((s) => s.owner === "your-agent" || s.owner === "you-only");
  const detailed = consoleSteps.filter(
    (s) => s.links.length > 0 || s.actions.some((a) => a.where || a.expect || a.url),
  );
  const basis = { source: 0, measured: 0, estimate: 0 };
  for (const s of all) {
    const b = s.time.basis;
    if (/^From the source|^Measured/i.test(b)) basis.source++;
    else if (/measured runs/i.test(b)) basis.measured++;
    else basis.estimate++;
  }
  const pits = all.flatMap((s) => s.pitfalls);
  const share = (n: number) => (all.length ? Math.round((100 * n) / all.length) : 0);
  return {
    steps: all.length,
    owners,
    agentShare: share(owners["your-agent"] ?? 0),
    doneForYouShare: share(owners["done-for-you"] ?? 0),
    detailShare: consoleSteps.length ? Math.round((100 * detailed.length) / consoleSteps.length) : 0,
    timeBasis: basis,
    blockers: pits.filter((p) => p.blocker).length,
    pitfalls: pits.length,
    code: !!g.oauth,
  };
}

const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(" ")
      .filter((w) => w.length > 2 && !["the", "and", "your", "for", "with", "app", "oauth"].includes(w)),
  );
const overlap = (a: string, b: string) => {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
};

export interface GoldMatch {
  tested: string;
  generated: string | null;
  ownerAgrees: boolean | null;
  timeInRange: boolean | null;
}

/**
 * Each tested step matched to a generated step of the same kind (priors.ts)
 * or with a similar title, best pairs first. Automatic and approximate: the
 * grader confirms each match in the report.
 */
export function goldCompare(generated: LabGuide, tested: LabGuide) {
  const gen = stepsOf(generated);
  const tst = stepsOf(tested);
  const kindOfStep = (s: LabStep) => kindOf(s.title, s.owner);
  // Best pairs first: same kind of step counts half, shared title words the rest.
  const pairs = tst
    .flatMap((t, ti) =>
      gen.map((g, gi) => {
        const k = kindOfStep(t);
        return { ti, gi, score: (k && k === kindOfStep(g) ? 0.5 : 0) + overlap(t.title, g.title) };
      }),
    )
    .filter((p) => p.score >= 0.5)
    .sort((a, b) => b.score - a.score);
  const byTested = new Map<number, number>();
  const usedGen = new Set<number>();
  for (const p of pairs)
    if (!byTested.has(p.ti) && !usedGen.has(p.gi)) {
      byTested.set(p.ti, p.gi);
      usedGen.add(p.gi);
    }
  const matches: GoldMatch[] = tst.map((t, ti) => {
    const gi = byTested.get(ti);
    if (gi === undefined) return { tested: t.title, generated: null, ownerAgrees: null, timeInRange: null };
    const m = gen[gi];
    const [lo, hi] = t.time.activeMin;
    const [glo, ghi] = m.time.activeMin;
    return {
      tested: t.title,
      generated: m.title,
      ownerAgrees: m.owner === t.owner,
      // Overlapping ranges, or within a factor of two of the tested range.
      timeInRange: glo <= Math.max(hi, 1) * 2 && ghi >= lo / 2,
    };
  });
  const matched = matches.filter((m) => m.generated);
  const testedBlockers = stepsOf(tested).flatMap((s) => s.pitfalls.filter((p) => p.blocker));
  const genProblems = gen.flatMap((s) => s.pitfalls);
  const blockersFound = testedBlockers.filter((b) =>
    genProblems.some((p) => overlap(`${b.what} ${b.error ?? ""}`, `${p.what} ${p.error ?? ""}`) >= 0.4),
  );
  const pct = (n: number, of: number) => (of ? Math.round((100 * n) / of) : null);
  return {
    matches,
    coverage: pct(matched.length, matches.length),
    ownerAgreement: pct(matched.filter((m) => m.ownerAgrees).length, matched.length),
    timeInRange: pct(matched.filter((m) => m.timeInRange).length, matched.length),
    blockers: { found: blockersFound.length, of: testedBlockers.length },
  };
}
