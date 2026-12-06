import { JOURNEY_STATES } from "@/lib/schema/constants";
import type { Guide, JourneyState } from "@/lib/schema/guide";

/**
 * "Do this next" (A24): one action for the developer's journey state,
 * derived deterministically so the page can update without a model call.
 */

/** Long-lead "start now" items matter until the developer submits for review (S8). */
const START_NOW_UNTIL: JourneyState = "S7";
const DEFAULT_STATE: JourneyState = "S2";

const order = (s: JourneyState) => JOURNEY_STATES.indexOf(s);

/** Parse a lead-time claim into days for ordering; unknown sorts first (most urgent). */
export function leadTimeDays(text: string | undefined): number {
  if (!text) return Number.POSITIVE_INFINITY;
  const match = text.match(
    /(\d+(?:\.\d+)?)\s*(?:(?:[–-]|to)\s*(\d+(?:\.\d+)?)\s*)?(business days?|days?|weeks?|months?)/i,
  );
  if (!match) return Number.POSITIVE_INFINITY;
  const high = Number(match[2] ?? match[1]);
  const unit = match[3].toLowerCase();
  const perUnit = unit.startsWith("month") ? 30 : unit.startsWith("week") ? 7 : 1;
  return high * perUnit;
}

function targetNeedsReview(guide: Guide): boolean {
  const audience = guide.inputs.audience ?? "public";
  const verdict = guide.sections.verdict.byStage.find((v) => v.stage === audience);
  return verdict ? verdict.facts.reviewRequired !== false : true;
}

export function doThisNext(guide: Guide, state: JourneyState = DEFAULT_STATE, done: ReadonlySet<string> = new Set()) {
  const { startNow, steps } = guide.sections;

  if (order(state) <= order(START_NOW_UNTIL) && targetNeedsReview(guide)) {
    const pending = startNow
      .filter((n) => n.owner === "developer" && !done.has(n.id))
      .sort((a, b) => leadTimeDays(b.leadTime?.text) - leadTimeDays(a.leadTime?.text));
    if (pending[0]) return `Start now: ${pending[0].item}.`;
  }

  const candidates = steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => !done.has(step.id) && order(step.journeyState) >= order(state))
    .sort(
      (a, b) =>
        order(a.step.journeyState) - order(b.step.journeyState) ||
        Number(b.step.owner === "developer") - Number(a.step.owner === "developer") ||
        a.index - b.index,
    );
  const next = candidates[0]?.step;
  if (!next) return "You've reached the end of the path. See After approval for ongoing obligations.";
  if (next.owner === "agent")
    return `Hand to your coding agent: ${next.title} (guide as Markdown: /guides/${guide.slug}.md).`;
  return `${next.title}.`;
}

/** Precomputed map for every journey state, with nothing marked done. */
export function doThisNextByState(guide: Guide): { byState: Record<JourneyState, string>; default: string } {
  const byState = Object.fromEntries(JOURNEY_STATES.map((s) => [s, doThisNext(guide, s)])) as Record<
    JourneyState,
    string
  >;
  return { byState, default: byState[DEFAULT_STATE] };
}
