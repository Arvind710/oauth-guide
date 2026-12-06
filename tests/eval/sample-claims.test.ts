import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Guide } from "@/lib/schema/guide";
import { drawSample, LIBRARY, QUOTA, stratumOf } from "../../scripts/sample-claims";

const guides = Object.fromEntries(
  LIBRARY.map((s) => [s, Guide.parse(JSON.parse(readFileSync(`data/library/${s}.json`, "utf8")))]),
);

describe("verification sample (eval.md §3.1)", () => {
  it("maps paths to strata", () => {
    expect(stratumOf("sections.verdict.byStage[2].reviewRequired")).toBe("path");
    expect(stratumOf("sections.verdict.byStage[2].wait")).toBe("time");
    expect(stratumOf("sections.steps[3].estTime")).toBe("time");
    expect(stratumOf("sections.afterApproval[0].claims[1]")).toBe("cost");
    expect(stratumOf("sections.steps[3].claims[0]")).toBe("steps");
    expect(stratumOf("sections.needOwnApp.claims[0]")).toBe("composio");
    expect(stratumOf("sections.startNow[0].claims[0]")).toBeNull();
  });

  it("draws 10 per guide, 50 unique claims, reproducibly", () => {
    const a = drawSample(guides);
    expect(a).toHaveLength(50);
    for (const s of LIBRARY) expect(a.filter((c) => c.guide === s)).toHaveLength(10);
    expect(new Set(a.map((c) => `${c.guide}:${c.id}`)).size).toBe(50);
    expect(drawSample(guides).map((c) => c.id)).toEqual(a.map((c) => c.id));
    const total = Object.values(QUOTA).reduce((t, n) => t + n, 0);
    expect(total).toBe(10);
  });
});
