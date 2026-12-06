import { JOURNEY_STATES } from "@/lib/schema/constants";
import type { Guide, JourneyState } from "@/lib/schema/guide";

/**
 * Journey navigator (A32): "where are you?" → a journey state, and the
 * page view that follows from it. Everything here is deterministic and runs
 * in the browser: setting the state needs no model call, and nothing is sent
 * to the server (progress lives in localStorage and the URL).
 *
 * State labels follow the journey states the pipeline assigns to steps
 * (draft prompt): S2 developer account … S12 ongoing compliance.
 */
export interface StateInfo {
  /** Quick-pick label, in the developer's words. */
  pick: string;
  /** Short name of the state. */
  name: string;
  /** Section IDs to highlight (guide page anchors). */
  sections: string[];
}

export const STATE_INFO: Record<JourneyState, StateInfo> = {
  S0: { pick: "Just exploring", name: "Exploring", sections: ["verdict", "need-own-app"] },
  S1: { pick: "Checking if Composio's managed app is enough", name: "Managed app?", sections: ["need-own-app", "composio"] },
  S1a: { pick: "Using Composio's managed app", name: "On the managed app", sections: ["need-own-app", "scopes", "composio"] },
  S1b: { pick: "The managed app isn't enough", name: "Need my own app", sections: ["need-own-app", "scopes", "start-now"] },
  S2: { pick: "Setting up a developer account", name: "Developer account", sections: ["start-now", "steps"] },
  S3: { pick: "Registering the app", name: "Registering", sections: ["steps", "composio"] },
  S4: { pick: "Configuring the consent screen", name: "Consent screen", sections: ["steps", "users-see"] },
  S5: { pick: "Choosing scopes", name: "Scopes", sections: ["scopes", "steps"] },
  S6: { pick: "Testing with my own account or testers", name: "Testing", sections: ["steps", "users-see", "blockers"] },
  S7: { pick: "Preparing the review submission", name: "Preparing submission", sections: ["start-now", "steps", "blockers"] },
  S8: { pick: "Submitted, waiting for review", name: "Waiting for review", sections: ["verdict", "steps", "blockers"] },
  S9: { pick: "The reviewer asked for changes", name: "Reviewer questions", sections: ["steps", "blockers"] },
  S10: { pick: "Approved", name: "Approved", sections: ["after-approval", "users-see"] },
  S11: { pick: "Live: users or their admins are connecting", name: "Live", sections: ["admin-kit", "blockers", "users-see"] },
  S12: { pick: "Keeping it running (renewals, re-review)", name: "Ongoing", sections: ["after-approval"] },
}; // prettier-ignore

/**
 * Free text → journey state, by ordered rules (first match wins). Later
 * states are checked first so "we submitted and got approved" is S10, and
 * negations ("not approved yet") fall through to the earlier state.
 */
const RULES: [JourneyState, RegExp][] = [
  ["S12", /\b(renew\w*|re-?verif\w*|re-?review|annual\w*|recertif\w*|security re-?assessment)\b/],
  ["S11", /\b(admin (approval|consent)|need admin|users? (are )?(connecting|using)|in production|went live|launched|live users)\b/],
  ["S9", /\b(reviewer|review team|asked (us|me) (for|to)|requested changes|rejected|rejection|follow-?up email)\b/],
  ["S10", /\b(?<!not |not yet |never )(approved|verified|passed (the )?review|got approval)\b/],
  ["S8", /\b(submitted|submission is (in|under)|under review|in review|pending review|waiting (for|on) (review|approval|google|microsoft|them))\b/],
  ["S7", /\b(prepar\w* (the |our |my )?(submission|review)|demo video|privacy policy|homepage|about to submit|ready to submit|scope justification)\b/],
  ["S6", /\b(testing|test users?|testers|trying it|tried it)\b/],
  ["S5", /\b(scopes?|permissions)\b/],
  ["S4", /\b(consent screen|branding|logo)\b/],
  ["S3", /\b(regist\w*|creat\w* (the |an |my |our )?(oauth )?(app|client|connection)|client id|redirect uri)\b/],
  ["S2", /\b(developer account|sign(ed|ing)? up|partner account|tenant)\b/],
  ["S1a", /\b(managed app|composio'?s app)\b/],
  ["S0", /\b(just (looking|exploring)|haven'?t started|not started|exploring)\b/],
]; // prettier-ignore

export function matchState(text: string): JourneyState | null {
  const t = text.toLowerCase().replace(/\s+/g, " ");
  for (const [state, re] of RULES) if (re.test(t)) return state;
  return null;
}

export const isJourneyState = (s: unknown): s is JourneyState =>
  typeof s === "string" && (JOURNEY_STATES as readonly string[]).includes(s);

/** Navigator state: the journey state and the steps marked done. Never sent to the server. */
export interface NavState {
  at?: JourneyState;
  done: string[];
}

const ID = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const MAX_DONE = 100;

/** Keep only well-formed IDs, and only IDs of steps or Start-now items in this guide when one is given. */
export function cleanState(s: { at?: unknown; done?: unknown }, guide?: Guide): NavState {
  const valid = guide ? new Set(stepIds(guide)) : null;
  const done = Array.isArray(s.done)
    ? [...new Set(s.done.filter((d): d is string => typeof d === "string" && ID.test(d) && (!valid || valid.has(d))))]
    : [];
  return { ...(isJourneyState(s.at) ? { at: s.at } : {}), done: done.slice(0, MAX_DONE) };
}

export const stepIds = (g: Guide) => [...g.sections.startNow.map((n) => n.id), ...g.sections.steps.map((s) => s.id)];

/** `?at=S8&done=a,b`: the shareable progress URL ("Share my progress"). */
export function toQuery(s: NavState): string {
  const p = new URLSearchParams();
  if (s.at) p.set("at", s.at);
  if (s.done.length) p.set("done", s.done.join(","));
  return p.toString();
}

export function fromQuery(q: string | URLSearchParams, guide?: Guide): NavState {
  const p = typeof q === "string" ? new URLSearchParams(q) : q;
  return cleanState({ at: p.get("at") ?? undefined, done: (p.get("done") ?? "").split(",").filter(Boolean) }, guide);
}

/** localStorage key per guide slug (progress carries across versions of one guide). */
export const storageKey = (slug: string) => `oauth-guide:nav:${slug}`;

const order = (s: JourneyState) => JOURNEY_STATES.indexOf(s);

/** Steps before the current state count as done (greyed), as do steps marked done. */
export function isStepDone(step: { id: string; journeyState: JourneyState }, s: NavState): boolean {
  return s.done.includes(step.id) || (!!s.at && order(step.journeyState) < order(s.at));
}
