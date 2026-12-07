import { loadProviderPath } from "./evidence-pack";
import type { EvidenceNote, ResolveOutput } from "./types";

/**
 * Reuse of our own tests for related products (plan 1f). Google's APIs share
 * one console (Google Cloud and the Google Auth platform) and Microsoft's share
 * Entra, so what we observed there while testing Gmail or Outlook holds for
 * Drive, Calendar, Teams or OneDrive too, most likely. Those provider-wide
 * observations go to the draft as `related` notes: a claim resting on them is
 * tagged I (inferred), never T, and says it was tested on the other product.
 * Observations about Composio are left out: generated guides don't cover it.
 */

const PROVIDERS: { id: string; host: RegExp; tested: string }[] = [
  { id: "google", host: /(^|\.)(google\.com|googleapis\.com)$/, tested: "Gmail" },
  { id: "microsoft", host: /(^|\.)(microsoft\.com|office\.com|live\.com|microsoftonline\.com)$/, tested: "Outlook" },
];

const hostOf = (s: string) => {
  try {
    return new URL(/^https?:\/\//.test(s) ? s : `https://${s}`).hostname.toLowerCase();
  } catch {
    return "";
  }
};

export function relatedProvider(
  r: Pick<ResolveOutput, "provider" | "officialDomains" | "devDocsUrl" | "authorizeUrl">,
) {
  const hosts = [...r.officialDomains, r.devDocsUrl, r.authorizeUrl ?? ""].map(hostOf).filter(Boolean);
  return PROVIDERS.find((p) => p.id === r.provider.toLowerCase() || hosts.some((h) => p.host.test(h)));
}

export async function relatedNotes(
  r: Pick<ResolveOutput, "product" | "provider" | "officialDomains" | "devDocsUrl" | "authorizeUrl">,
  dir?: string,
): Promise<EvidenceNote[]> {
  const p = relatedProvider(r);
  // The tested product itself goes through the library pipeline, not this.
  if (!p || r.product.toLowerCase().includes(p.tested.toLowerCase())) return [];
  const path = await loadProviderPath(p.id, dir).catch(() => null);
  if (!path) return [];
  return path.claims
    .filter((c) => c.tag === "T" && !/composio/i.test(c.text))
    .flatMap((c) =>
      c.sources.slice(0, 1).map((src) => ({
        id: `rel-${c.id}`,
        kind: "related" as const,
        topic: "provider_wide",
        fact: c.text,
        url: src.url,
        title: `Tested by us on ${p.tested} (same ${path.provider} console), not on ${r.product}`,
        quote: `Observed first-hand while testing ${p.tested}: ${c.text}`,
      })),
    );
}
