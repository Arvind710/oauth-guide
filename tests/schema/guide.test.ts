import { describe, expect, it } from "vitest";
import { Guide } from "@/lib/schema/guide";
import { ProviderPath } from "@/lib/schema/provider-path";
import { RunEvent } from "@/lib/schema/events";
import { claim, p1Guide, p3Guide } from "../fixtures/guides";

const issuesFor = (value: unknown) => {
  const r = Guide.safeParse(value);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("Guide schema", () => {
  it("accepts both golden fixtures and round-trips them through JSON", () => {
    for (const g of [p1Guide(), p3Guide()]) {
      expect(issuesFor(g)).toEqual([]);
      expect(Guide.parse(JSON.parse(JSON.stringify(g)))).toEqual(g);
    }
  });

  it("rejects a version that is not a ULID", () => {
    expect(issuesFor({ ...p1Guide(), version: "v1" })).toContain("version");
  });

  it("rejects non-http(s) source URLs (EC-K02)", () => {
    const g = p1Guide();
    g.sections.needOwnApp.claims[0] = claim("x", "text", {
      sources: [{ url: "javascript:alert(1)", title: "t", retrievedAt: "2026-12-05", quote: "q" }],
    });
    expect(issuesFor(g).some((p) => p.includes("sources.0.url"))).toBe(true);
  });

  it("rejects quotes over 300 characters, unknown tags and bad dates", () => {
    const g = p1Guide();
    g.sections.needOwnApp.claims = [
      claim("a", "t", {
        sources: [{ url: "https://e.example", title: "t", retrievedAt: "2026-12-05", quote: "x".repeat(301) }],
      }),
      { ...claim("b", "t"), tag: "maybe" as never },
      { ...claim("c", "t"), lastChecked: "5 Dec 2026" },
    ];
    const issues = issuesFor(g);
    expect(issues).toContain("sections.needOwnApp.claims.0.sources.0.quote");
    expect(issues).toContain("sections.needOwnApp.claims.1.tag");
    expect(issues).toContain("sections.needOwnApp.claims.2.lastChecked");
  });

  it("accepts tailored slugs with an inputs hash and rejects malformed slugs", () => {
    expect(issuesFor({ ...p1Guide(), slug: "gmail~3f9a2c1e" })).toEqual([]);
    expect(issuesFor({ ...p1Guide(), slug: "Gmail" })).toContain("slug");
    expect(issuesFor({ ...p1Guide(), slug: "gmail~xyz" })).toContain("slug");
  });

  it("limits the use-case input to 300 characters (EC-A11)", () => {
    const g = p1Guide();
    g.inputs.useCase = "x".repeat(301);
    expect(issuesFor(g)).toContain("inputs.useCase");
  });
});

describe("ProviderPath schema", () => {
  it("accepts a provider path with a default product and partial sections", () => {
    const parsed = ProviderPath.safeParse({
      provider: "example-cloud",
      version: "2026-12-05",
      defaultProduct: "fixture-mail",
      claims: [claim("p.verify", "Brand verification applies to every product.")],
      sections: { afterApproval: [] },
    });
    expect(parsed.success).toBe(true);
  });
});

describe("RunEvent schema", () => {
  it("accepts each event type and rejects unknown types", () => {
    const ok = [
      { type: "run.started", runId: "r", query: "q", inputs: { assumedDefaults: [] } },
      { type: "activity", stage: "P1", message: "Resolved" },
      { type: "section.ready", section: "steps", data: [] },
      { type: "claim.checked", claimId: "c", status: "downgraded", note: "no source" },
      { type: "run.done", slug: "s", version: "v", partial: false },
      { type: "run.error", stage: "P2", code: "SEARCH_FAILED", message: "m", recoverable: true },
    ];
    for (const e of ok) expect(RunEvent.safeParse(e).success).toBe(true);
    expect(RunEvent.safeParse({ type: "run.paused" }).success).toBe(false);
  });
});
