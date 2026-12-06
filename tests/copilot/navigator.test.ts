import { describe, expect, it } from "vitest";
import { cleanState, fromQuery, isStepDone, matchState, STATE_INFO, toQuery } from "@/lib/copilot/navigator";
import { doThisNext } from "@/lib/rules/do-this-next";
import { JOURNEY_STATES } from "@/lib/schema/guide";
import { p3Guide } from "../fixtures/guides";

describe("matchState (A32 stage mapping)", () => {
  it.each([
    ["we submitted three weeks ago", "S8"],
    ["Still waiting on Google", "S8"],
    ["The reviewer asked us for a new demo video", "S9"],
    ["We got approved yesterday", "S10"],
    ["submitted, not approved yet", "S8"],
    ["customers say they need admin approval", "S11"],
    ["time for the annual re-verification", "S12"],
    ["working on the privacy policy and demo video", "S7"],
    ["adding test users", "S6"],
    ["which scopes do I need?", "S5"],
    ["setting up the consent screen", "S4"],
    ["registering the app now", "S3"],
    ["just exploring", "S0"],
  ])("%s → %s", (text, state) => {
    expect(matchState(text)).toBe(state);
  });

  it("returns null when nothing matches, so the model can ask", () => {
    expect(matchState("hello there")).toBeNull();
  });

  it("has a quick pick and highlighted sections for every state", () => {
    for (const s of JOURNEY_STATES) {
      expect(STATE_INFO[s].pick.length).toBeGreaterThan(0);
      expect(STATE_INFO[s].sections.length).toBeGreaterThan(0);
    }
  });
});

describe("navigator state", () => {
  const g = p3Guide();
  const ids = g.sections.steps.map((s) => s.id);

  it("round-trips through the progress URL", () => {
    const s = { at: "S8" as const, done: ids.slice(0, 2) };
    expect(fromQuery(toQuery(s), g)).toEqual(s);
  });

  it("drops unknown states, malformed IDs and IDs not in the guide", () => {
    expect(cleanState({ at: "S99", done: ["../x", "nope", ids[0], ids[0]] }, g)).toEqual({ done: [ids[0]] });
    expect(fromQuery("at=<script>&done=")).toEqual({ done: [] });
  });

  it("changes Do this next for S8 without a model call (AC)", () => {
    const at = matchState("we submitted three weeks ago")!;
    expect(doThisNext(g, at)).toBe(g.sections.verdict.doThisNext.byState[at] ?? doThisNext(g, at));
    expect(doThisNext(g, at)).not.toBe(doThisNext(g, "S2"));
  });

  it("greys steps before the current state and steps marked done", () => {
    const early = g.sections.steps.find((s) => s.journeyState < "S8" && s.journeyState.length === 2)!;
    expect(isStepDone(early, { at: "S8", done: [] })).toBe(true);
    expect(isStepDone(early, { done: [] })).toBe(false);
    expect(isStepDone(early, { done: [early.id] })).toBe(true);
  });
});
