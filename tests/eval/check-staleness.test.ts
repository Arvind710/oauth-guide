import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Guide } from "@/lib/schema/guide";
import { byoCoverage, staleClaims } from "../../scripts/check-staleness";

const shopify = Guide.parse(JSON.parse(readFileSync("data/library/shopify.json", "utf8")));

describe("library health (eval.md §11)", () => {
  it("nothing is stale today; everything is stale a year on", () => {
    expect(staleClaims({ shopify }, "2026-12-06")).toHaveLength(0);
    expect(staleClaims({ shopify }, "2027-12-06").length).toBeGreaterThan(0);
  });

  it("counts BYO toolkits with a fresh guide", () => {
    const toolkits = { shopify: { managed: false }, other: { managed: false }, gmail: { managed: true } };
    expect(byoCoverage({ shopify }, toolkits, "2026-12-06")).toEqual({ byo: 2, fresh: 1, share: 0.5 });
    expect(byoCoverage({ shopify }, toolkits, "2027-12-06").fresh).toBe(0);
  });
});
