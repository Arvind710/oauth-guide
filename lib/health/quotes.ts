import { keys } from "@/lib/store/keys";
import type { Store } from "@/lib/store/types";
import type { LabGuide } from "@/lib/schema/guide-v2";

/**
 * Source freshness (f1): does each claim's quote still appear on the page it
 * cites? Shared by the weekly health script (scripts/check-quotes.ts) and the
 * site, which re-checks a guide at most once a week, after serving it
 * (no scheduler, no secret). A claim whose quote is gone is flagged on the
 * page as "the source has changed since this was checked". It catches changed
 * or removed wording, not new text added elsewhere on the page.
 */
/** Lower-case, entity- and markup-free, punctuation-insensitive text for substring checks. */
export function normaliseText(s: string): string {
  return s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&quot;|&#34;|&ldquo;|&rdquo;|[“”]/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;|[‘’]/g, "'")
    .replace(/[*_`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .toLowerCase()
    .trim();
}

/** A quote counts as present if any 8-word window of it appears (tolerates elisions and table markup). */
export function quotePresent(quote: string, page: string): boolean {
  const q = normaliseText(quote).split(" ").filter(Boolean);
  if (q.length === 0) return true;
  if (q.length <= 8) return page.includes(q.join(" "));
  for (let i = 0; i + 8 <= q.length; i += 2) if (page.includes(q.slice(i, i + 8).join(" "))) return true;
  return false;
}

/** What the guide page needs: claims whose quoted source no longer has the quote. */
export interface QuoteHealth {
  checkedOn: string;
  /** Claim IDs with at least one source whose quote is gone. */
  changed: string[];
  /** Pages that couldn't be read (JavaScript-only, blocked): not counted as changed. */
  unreadable: number;
}

const WEEK = 7 * 24 * 60 * 60;
const OWN = /github\.com\/[^/]+\/oauth-guide\//;

async function fetchPage(url: string, timeoutMs = 10_000): Promise<string | null> {
  if (OWN.test(url) || !/^https:\/\//.test(url)) return null;
  try {
    const r = await fetch(url, {
      headers: { "user-agent": "oauth-guide-quote-check", accept: "text/html", "accept-language": "en-US,en;q=0.9" },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    const text = normaliseText(await r.text());
    return text.length < 500 ? null : text;
  } catch {
    return null;
  }
}

export async function checkGuideQuotes(
  guide: LabGuide,
  fetchText: (url: string) => Promise<string | null> = fetchPage,
  today = new Date().toISOString().slice(0, 10),
): Promise<QuoteHealth> {
  const pages = new Map<string, Promise<string | null>>();
  const changed = new Set<string>();
  const unreadable = new Set<string>();
  for (const claim of guide.phases.flatMap((p) => p.steps.flatMap((s) => s.claims)))
    for (const s of claim.sources) {
      const url = s.url.split("#")[0];
      if (OWN.test(url) || !s.quote.trim()) continue;
      if (!pages.has(url)) pages.set(url, fetchText(url));
      const page = await pages.get(url)!;
      if (page === null) unreadable.add(url);
      else if (!quotePresent(s.quote, page)) changed.add(claim.id);
    }
  return { checkedOn: today, changed: [...changed], unreadable: unreadable.size };
}

export const readQuoteHealth = (store: Store, slug: string) => store.get<QuoteHealth>(keys.quoteHealth(slug));

/** Re-check a guide's sources if the last check is over a week old; one run at a time per guide. */
export async function refreshQuoteHealth(store: Store, guide: LabGuide): Promise<QuoteHealth | null> {
  if (!store.persistent) return null;
  if (!(await store.setIfAbsent(keys.quoteHealthLock(guide.slug), 1, WEEK))) return null;
  const health = await checkGuideQuotes(guide);
  await store.set(keys.quoteHealth(guide.slug), health, { ttlSeconds: 5 * WEEK });
  return health;
}
