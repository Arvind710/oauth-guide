import { describe, expect, it } from "vitest";
import { errorIndexEntries } from "@/lib/agent/derive";
import { lookupError } from "@/lib/error-lookup";
import { keys } from "@/lib/store/keys";
import { MemoryStore } from "@/lib/store/memory";
import { p3Guide } from "../fixtures/guides";
import { withSamplesOnlyData } from "../fixtures/samples-only";

/** Persist a guide the way pipeline P5 does (guide + error index). */
async function storeWithFixture() {
  const s = new MemoryStore();
  // A slug with no timeline guide: a timeline guide replaces its v1 guide in lookups.
  const g = { ...p3Guide(), slug: "acme-mail" };
  await s.set(keys.guideVersion(g.slug, g.version), g);
  await s.set(keys.guideLatest(g.slug), g.version);
  for (const e of errorIndexEntries(g)) await s.sadd(keys.errorCorpus, JSON.stringify({ error: e.error, ...e.ref }));
  return { s, g };
}

withSamplesOnlyData();

describe("error lookup (A23)", () => {
  it("finds Error 403: access_denied exactly, with recovery steps", async () => {
    const { s, g } = await storeWithFixture();
    const hits = await lookupError("Error 403: access_denied", s);
    const hit = hits.find((h) => h.slug === g.slug)!;
    expect(hit).toMatchObject({ slug: g.slug, claimId: "blockers.403", exact: true });
    expect(hit.recovery[0]).toContain("test list");
    expect(hit.href).toBe(`/guides/${g.slug}/v/${g.version}#claim-blockers.403`);
  });

  it("finds AADSTS16000 from the code alone", async () => {
    const { s } = await storeWithFixture();
    const hits = await lookupError("AADSTS16000", s);
    expect(hits[0]).toMatchObject({ claimId: "blockers.account", exact: false });
  });

  it("finds a long pasted error with request noise", async () => {
    const { s } = await storeWithFixture();
    const pasted =
      "Sign in failed. AADSTS16000: SelectUserAccount - This is a test error message. Trace ID: 0a1b2c3d-1111-2222-3333-444455556666 Timestamp: 2026-12-06 10:00:00Z";
    expect((await lookupError(pasted, s))[0]?.claimId).toBe("blockers.account");
  });

  it("returns nothing for an unrelated error", async () => {
    const { s } = await storeWithFixture();
    expect(await lookupError("ECONNRESET socket hang up", s)).toEqual([]);
  });

  it("answers from a timeline guide's steps, linking to the step", async () => {
    const hits = await lookupError("Error 400: redirect_uri_mismatch", new MemoryStore());
    const gmail = hits.find((h) => h.slug === "gmail");
    expect(gmail).toMatchObject({ exact: true });
    expect(gmail!.href).toMatch(/^\/guides\/gmail#step-/);
    expect(hits.some((h) => h.slug === "gmail" && h.href.includes("/v/"))).toBe(false);
  });

  it("searches the sample guides with no store contents", async () => {
    const hits = await lookupError("access_denied", new MemoryStore());
    expect(hits.length).toBeGreaterThan(0);
  });
});
