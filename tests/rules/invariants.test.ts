import { describe, expect, it } from "vitest";
import { checkInvariants, normaliseUrl, type InvariantId } from "@/lib/rules/invariants";
import type { Guide } from "@/lib/schema/guide";
import { claim, p1Guide, p3Guide } from "../fixtures/guides";

const ids = (g: Guide, options?: Parameters<typeof checkInvariants>[1]) =>
  [...new Set(checkInvariants(g, options).map((v) => v.invariant))].sort();
const only = (inv: InvariantId) => [inv];

describe("golden fixtures pass every invariant", () => {
  it.each([
    ["P1", p1Guide],
    ["P3", p3Guide],
  ] as const)("%s", (_n, make) => {
    expect(checkInvariants(make())).toEqual([]);
  });
});

describe("INV-1: facts live in claims", () => {
  it("fails on duplicate claim IDs", () => {
    const g = p1Guide();
    g.sections.needOwnApp.claims.push(claim("steps.register", "Duplicate."));
    expect(ids(g)).toEqual(only("INV-1"));
  });

  it("fails on references to unknown claims", () => {
    const g = p3Guide();
    g.sections.evidence.conflicts[0].claims.push("no.such.claim");
    expect(ids(g)).toEqual(only("INV-1"));
  });

  it("fails when free text states a quantity", () => {
    const g = p1Guide();
    g.sections.steps[0].title = "Register the integration (takes 5 minutes)";
    expect(ids(g)).toEqual(only("INV-1"));
  });
});

describe("INV-2: confident tags need a quoted source", () => {
  it("fails for an S claim without sources and for an empty quote", () => {
    const g = p1Guide();
    g.sections.needOwnApp.claims = [claim("a", "Sourced?", { tag: "S", sources: [] })];
    expect(ids(g)).toEqual(only("INV-2"));
    g.sections.needOwnApp.claims = [
      claim("a", "Sourced?", {
        sources: [{ url: "https://e.example", title: "t", retrievedAt: "2026-12-05", quote: " " }],
      }),
    ];
    expect(ids(g)).toEqual(only("INV-2"));
  });

  it("passes for I and ? claims without sources", () => {
    const g = p1Guide();
    g.sections.needOwnApp.claims = [
      claim("a", "Inferred.", { tag: "I", sources: [] }),
      claim("b", "Unclear.", { tag: "?", sources: [] }),
    ];
    expect(checkInvariants(g)).toEqual([]);
  });
});

describe("INV-3: quantities need a basis", () => {
  it("fails for a number without a basis, passes with a basis or a ? tag", () => {
    const g = p1Guide();
    g.sections.needOwnApp.claims = [claim("a", "Review takes 3 days.")];
    expect(ids(g)).toEqual(only("INV-3"));
    g.sections.needOwnApp.claims = [claim("a", "Review takes 3 days.", { basis: "Provider status page" })];
    expect(checkInvariants(g)).toEqual([]);
    g.sections.needOwnApp.claims = [claim("a", "Review takes 3 days.", { tag: "?", sources: [] })];
    expect(checkInvariants(g)).toEqual([]);
  });
});

describe("INV-4: live URLs come from the run's tool results", () => {
  it("fails for a URL that was not seen, ignoring fragments and trailing slashes", () => {
    const g = p1Guide();
    const seen = new Set(
      [...new Set(JSON.stringify(g).match(/https:\/\/developers\.example\.com[^"]*/g))].map(normaliseUrl),
    );
    expect(checkInvariants(g, { allowedUrls: seen })).toEqual([]);
    g.sections.needOwnApp.claims[0] = claim("x", "Invented.", {
      sources: [{ url: "https://invented.example/page", title: "t", retrievedAt: "2026-12-05", quote: "q" }],
    });
    expect(ids(g, { allowedUrls: seen })).toEqual(only("INV-4"));
    expect(normaliseUrl("https://Developers.Example.com/docs/#part")).toBe("https://developers.example.com/docs");
  });
});

describe("INV-5: one verdict per audience stage", () => {
  it("fails when a stage is missing or duplicated, but not for NOT_OAUTH2 guides", () => {
    const g = p1Guide();
    g.sections.verdict.byStage.pop();
    expect(ids(g)).toEqual(only("INV-5"));
    g.sections.verdict.byStage.push(p1Guide().sections.verdict.byStage[0], p1Guide().sections.verdict.byStage[0]);
    // A duplicated verdict also duplicates its claim IDs, so INV-1 fires too.
    expect(ids(g)).toEqual(["INV-1", "INV-5"]);
    const n = p1Guide();
    n.pattern = "NOT_OAUTH2";
    n.sections.verdict.byStage = [];
    expect(checkInvariants(n)).toEqual([]);
  });
});

describe("INV-6: difficulty matches the rule", () => {
  it("fails when the stored level or reason differs from the rule", () => {
    const g = p3Guide();
    g.sections.verdict.byStage[2].difficulty = "moderate";
    expect(ids(g)).toEqual(only("INV-6"));
    const h = p3Guide();
    h.sections.verdict.byStage[2].difficultyReason = "Feels hard.";
    expect(ids(h)).toEqual(only("INV-6"));
  });

  it("depends on the stated account type", () => {
    const g = p3Guide();
    g.inputs.accountType = "company";
    expect(ids(g)).toEqual(only("INV-6"));
  });
});

describe("INV-7: blocked needs a way out", () => {
  it("fails when a blocked stage has no way out", () => {
    const g = p3Guide();
    delete g.sections.verdict.byStage[1].blockedWayOut;
    expect(ids(g)).toEqual(only("INV-7"));
  });
});

describe("INV-8: required sections have content or an explicit unknown", () => {
  it("fails for an empty section, passes with an explicit unknown", () => {
    const g = p1Guide();
    g.sections.blockers = [];
    expect(ids(g)).toEqual(only("INV-8"));
    g.sections.evidence.unknowns.push({ topic: "blockers", howToFindOut: "Search the forum." });
    expect(checkInvariants(g)).toEqual([]);
  });

  it("requires a Composio callback URI or an explicit unknown", () => {
    const g = p1Guide();
    delete g.sections.composio.callbackUri;
    expect(ids(g)).toEqual(only("INV-8"));
  });
});

describe("INV-9: persisted versions are immutable", () => {
  it("fails when stored content under the same version differs", () => {
    const stored = p1Guide();
    const edited = p1Guide();
    edited.sections.needOwnApp.claims[0].text = "Edited after publishing.";
    expect(ids(edited, { previous: stored })).toEqual(only("INV-9"));
    expect(checkInvariants(p1Guide(), { previous: stored })).toEqual([]);
    expect(checkInvariants(edited, { previous: { ...stored, version: "01KBQ8Z5V2J9W4XG7T3M6N0PRV" } })).toEqual([]);
  });
});
