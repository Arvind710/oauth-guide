import { describe, expect, it } from "vitest";
import { aggregate, inventedNumberCandidates, officialSourceCited, rootDomain, scoreRun } from "@/lib/eval/metrics";
import { claim, p1Guide, p3Guide } from "../fixtures/guides";

const src = (quote: string, url = "https://developers.google.com/x") => ({
  url,
  quote,
  title: "Docs",
  retrievedAt: "2026-12-05",
});

describe("eval metrics (eval.md §4.3)", () => {
  it("LE-2: a number in neither quote nor basis is a candidate; sourced, ranged and '?' numbers are not", () => {
    const at = (c: ReturnType<typeof claim>) => ({ claim: c, path: "p" });
    const cands = inventedNumberCandidates([
      at(claim("a", "Review takes 3–5 business days.", { tag: "S", sources: [src("usually 3 to 5 business days")] })),
      at(claim("b", "Review takes 6 weeks.", { tag: "S", sources: [src("review can take several weeks")] })),
      at(claim("c", "Review takes 6 weeks.", { tag: "?", sources: [] })),
      at(claim("d", "Up to 100 users.", { tag: "S", sources: [src("a cap of 1,000 users")] })),
      at(claim("e", "Up to 1,000 users.", { tag: "S", sources: [src("a cap of 1000 users")] })),
      at(claim("f", "About 4 weeks.", { tag: "R", sources: [], basis: "Developers report 4 weeks." })),
    ]);
    expect(cands.map((c) => c.claimId)).toEqual(["b", "d"]);
  });

  it("LE-4: official = an S claim on the provider's registrable domain", () => {
    expect(rootDomain("developers.google.com")).toBe("google.com");
    for (const g of [p1Guide(), p3Guide()]) {
      const r = officialSourceCited(g);
      expect(typeof r.verdict).toBe("boolean");
      expect(typeof r.steps).toBe("boolean");
    }
  });

  it("scores a run and aggregates against the gates", () => {
    const g = p3Guide();
    const m = scoreRun({
      app: "Gmail",
      runId: "r1",
      guide: g,
      preSelfCheck: g,
      violations: [{ invariant: "INV-4", path: "x", message: "URL not seen" }],
      startedAt: 0,
      firstSectionAt: 40_000,
      doneAt: 100_000,
      costUsd: 0.5,
      errored: false,
    });
    expect(m).toMatchObject({ fullGuideS: 100, firstSectionS: 40, inventedUrls: 1, audienceBranches: true });
    const failed = scoreRun({
      ...{ app: "X", runId: "r2", guide: null, violations: [] },
      startedAt: 0,
      firstSectionAt: null,
      doneAt: null,
      costUsd: 0.1,
      errored: true,
    });
    expect(failed.outcome).toBe("error");
    const a = aggregate([m, { ...m, fullGuideS: 140 }, failed]);
    expect(a.LE3).toMatchObject({ median: 120, max: 140, gate: true });
    expect(a.LE6.inventedUrls).toBe(2);
    expect(a.LE12.partial).toBe(1);
  });
});

describe("model overrides for evaluation runs", () => {
  it("accepts only priced models", async () => {
    const { stageConfig, STAGE_MODEL } = await import("@/lib/agent/models");
    expect(stageConfig("draft", {})).toEqual(STAGE_MODEL.draft);
    expect(stageConfig("draft", { MODEL_DRAFT: "claude-opus-5-5" }).model).toBe("claude-opus-5-5");
    expect(() => stageConfig("selfcheck", { MODEL_SELFCHECK: "gpt-x" })).toThrow(/not one of/);
  });
});
