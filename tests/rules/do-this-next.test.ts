import { describe, expect, it } from "vitest";
import { doThisNext, doThisNextByState, leadTimeDays } from "@/lib/rules/do-this-next";
import { JOURNEY_STATES } from "@/lib/schema/guide";
import { p1Guide, p3Guide } from "../fixtures/guides";

describe("Do this next (A24)", () => {
  it("puts the longest-lead start-now item first when the target audience needs review", () => {
    expect(doThisNext(p3Guide(), "S2")).toBe("Start now: Contact a security assessor.");
  });

  it("moves to the next start-now item once one is done", () => {
    expect(doThisNext(p3Guide(), "S2", new Set(["n-assessor"]))).toBe(
      "Start now: Publish a privacy policy on your own domain.",
    );
  });

  it("stops suggesting start-now items after submission (S8)", () => {
    expect(doThisNext(p3Guide(), "S8")).toBe("Submit for verification.");
  });

  it("hands agent-owned steps to the coding agent with the Markdown link", () => {
    const done = new Set(["n-assessor", "n-policy"]);
    expect(doThisNext(p3Guide(), "S2", done)).toBe(
      "Hand to your coding agent: Create the cloud project and enable the mail API (guide as Markdown: /guides/fixture-mail.md).",
    );
  });

  it("prefers developer-owned steps within the same journey state", () => {
    expect(doThisNext(p1Guide(), "S4")).toBe("Register the integration.");
    expect(doThisNext(p1Guide(), "S4", new Set(["s-register"]))).toMatch(
      /^Hand to your coding agent: Add the redirect URI/,
    );
  });

  it("ignores start-now items when no review is needed, and reports the end of the path", () => {
    expect(doThisNext(p1Guide(), "S2")).toBe("Register the integration.");
    expect(doThisNext(p1Guide(), "S12")).toMatch(/^You've reached the end of the path/);
  });

  it("precomputes a value for every journey state, defaulting to S2", () => {
    const map = doThisNextByState(p3Guide());
    expect(Object.keys(map.byState)).toEqual([...JOURNEY_STATES]);
    expect(map.default).toBe(map.byState.S2);
  });
});

describe("leadTimeDays", () => {
  it.each([
    ["3 to 6 weeks", 6 * 7],
    ["3–6 weeks", 42],
    ["1 to 2 days", 2],
    ["about 2 months", 60],
    ["5 business days", 5],
    ["several weeks", Infinity],
    [undefined, Infinity],
  ] as const)("%s → %s days", (text, expected) => {
    expect(leadTimeDays(text)).toBe(expected);
  });
});
