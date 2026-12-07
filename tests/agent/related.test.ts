import { describe, expect, it } from "vitest";
import { tagFor } from "@/lib/agent/draft";
import { relatedNotes, relatedProvider } from "@/lib/agent/related";
import type { EvidenceNote } from "@/lib/agent/types";

const r = (product: string, provider: string, domains: string[]) => ({
  product,
  provider,
  officialDomains: domains,
  devDocsUrl: `https://${domains[0]}/docs`,
  authorizeUrl: null,
});

describe("related tested products (plan 1f)", () => {
  it("knows Google and Microsoft products by provider or domain", () => {
    expect(relatedProvider(r("Google Drive", "Google", ["developers.google.com"]))?.id).toBe("google");
    expect(relatedProvider(r("YouTube Data API", "YouTube", ["developers.google.com"]))?.id).toBe("google");
    expect(relatedProvider(r("Microsoft Teams", "Microsoft", ["learn.microsoft.com"]))?.id).toBe("microsoft");
    expect(relatedProvider(r("Asana", "Asana", ["developers.asana.com"]))).toBeUndefined();
  });

  it("gives Drive our Gmail console observations, without Composio, as related notes", async () => {
    const notes = await relatedNotes(r("Google Drive", "Google", ["developers.google.com"]));
    expect(notes.length).toBeGreaterThan(5);
    for (const n of notes) {
      expect(n.kind).toBe("related");
      expect(n.title).toMatch(/Tested by us on Gmail .*not on Google Drive/);
      expect(`${n.fact} ${n.quote}`).not.toMatch(/composio/i);
    }
    expect(notes.some((n) => /access_denied/.test(n.fact))).toBe(true);
  });

  it("nothing for the tested product itself or unrelated products", async () => {
    expect(await relatedNotes(r("Gmail", "Google", ["developers.google.com"]))).toEqual([]);
    expect(await relatedNotes(r("Asana", "Asana", ["developers.asana.com"]))).toEqual([]);
  });

  it("a claim resting only on related notes is an inference, never tested", () => {
    const rel = { kind: "related" } as EvidenceNote;
    const off = { kind: "official" } as EvidenceNote;
    expect(tagFor("S", [rel])).toBe("I");
    expect(tagFor("S", [rel, off])).toBe("S");
  });
});
