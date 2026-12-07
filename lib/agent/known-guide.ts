import { findToolkit } from "@/lib/composio/snapshot";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";

/**
 * A home-bar query that means one of the tested guides: its name ("Gmail",
 * "notion") or a URL on its sites ("notion.so", "https://shopify.dev/docs/apps",
 * "developers.google.com/workspace/gmail"). Those open the tested guide; a
 * research run would cost money and its result would sit behind the tested one.
 */
const SITES: Record<string, RegExp> = {
  github: /(^|\.)github\.(com|dev)$|(^|\.)githubusercontent\.com$/,
  gmail: /(^|\.)gmail\.com$/,
  notion: /(^|\.)notion\.(so|com|site)$/,
  shopify: /(^|\.)shopify\.(com|dev)$|(^|\.)myshopify\.com$/,
};

function asUrl(q: string): URL | null {
  const s = /^[a-z][a-z0-9+.-]*:\/\//i.test(q) ? q : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(q) ? `https://${q}` : null;
  if (!s) return null;
  try {
    return new URL(s);
  } catch {
    return null;
  }
}

export function knownGuideFor(query: string): string | undefined {
  const q = query.trim();
  const tested = new Set(labSlugs());
  const byName = findToolkit(q) ?? q.toLowerCase();
  if (tested.has(byName)) return byName;
  const product = labSlugs().find((s) => loadLabGuide(s)!.product.toLowerCase() === q.toLowerCase());
  if (product) return product;
  const url = asUrl(q);
  if (!url) return undefined;
  const host = url.hostname.toLowerCase();
  for (const [slug, re] of Object.entries(SITES)) if (tested.has(slug) && re.test(host)) return slug;
  // Google's docs serve many products: the path says which ("…/workspace/gmail/…").
  if (/(^|\.)google\.com$/.test(host) && /\/gmail(\/|$)/i.test(url.pathname) && tested.has("gmail")) return "gmail";
  return undefined;
}
