import { matchError } from "@/lib/rules/errors";
import type { LabGuide } from "@/lib/schema/guide-v2";
import { stepsFor, type PathChoice } from "./path";

/**
 * Built-in help, free first: what the developer pastes ("Error 400:
 * redirect_uri_mismatch", "Ineligible accounts not added", or a description)
 * is matched against the guide's own pitfalls in the browser, with no model
 * call. The current step ranks first, then its phase, then the whole path.
 */
export interface PitfallHit {
  stepId: string;
  stepTitle: string;
  /** Step number on the chosen path. */
  n: number;
  what: string;
  error?: string;
  fix: string;
  claimIds: string[];
  blocker: boolean;
  exact: boolean;
  score: number;
}

export function matchPitfall(
  text: string,
  guide: LabGuide,
  /** The reader's answers; null searches every step in the guide (site-wide error lookup). */
  choice: PathChoice | null,
  stepId?: string,
  limit = 5,
): PitfallHit[] {
  const phases = choice ? stepsFor(guide, choice) : guide.phases;
  const steps = phases.flatMap((p) => p.steps.map((s) => ({ s, phase: p.id })));
  const phaseOf = new Map(steps.map(({ s, phase }) => [s.id, phase]));
  const entries = steps.flatMap(({ s }, i) =>
    s.pitfalls.flatMap((p) => {
      const item = { step: s, n: i + 1, p };
      return [...(p.error ? [{ error: p.error, item }] : []), { error: p.what, item }];
    }),
  );
  const near = (id: string) => (id === stepId ? 2 : stepId && phaseOf.get(id) === phaseOf.get(stepId) ? 1 : 0);
  const best = new Map<string, PitfallHit>();
  for (const m of matchError(text, entries, 0.5)) {
    const { step, n, p } = m.item;
    const key = `${step.id}:${p.what}`;
    const prev = best.get(key);
    if (prev && prev.score >= m.score) continue;
    best.set(key, {
      stepId: step.id,
      stepTitle: step.title,
      n,
      what: p.what,
      ...(p.error ? { error: p.error } : {}),
      fix: p.fix,
      claimIds: p.claimIds,
      blocker: p.blocker,
      exact: m.exact,
      score: m.score,
    });
  }
  return [...best.values()]
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score || near(b.stepId) - near(a.stepId))
    .slice(0, limit);
}
