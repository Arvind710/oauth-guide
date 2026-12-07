/**
 * A link that opens a source at the quoted sentence and highlights it, using a
 * URL text fragment (`#:~:text=start,end`). Browsers without support, or a
 * page whose wording has changed, simply open the page at the top.
 * Long quotes use their first and last few words, which survives small
 * differences in between (markup, line breaks), plus a second directive with
 * the first words alone, in case the page's wording changed near the end
 * (the browser highlights whichever matches). An elided quote ("… ") uses
 * its longest part.
 */
const EDGE_WORDS = 4;
/** Hands-on notes quote our own summary, not the page's words: link to the finding's anchor only. */
const OWN_EVIDENCE = /^https:\/\/github\.com\/[^/]+\/oauth-guide\//;

const enc = (s: string) =>
  encodeURIComponent(s)
    .replace(/-/g, "%2D")
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function quoteLink(url: string, quote: string | undefined): string {
  if (!quote?.trim() || url.includes(":~:") || OWN_EVIDENCE.test(url)) return url;
  const part = quote
    .split(/\s*(?:\.\.\.|…|\[\.\.\.\])\s*/)
    .map((p) =>
      p
        // Markdown emphasis and code marks, not the underscores inside words (offline_access, client_id).
        .replace(/[`"“”]/g, "")
        .replace(/\*\*|__/g, "")
        .replace(/(^|[\s(])[*_]+(?=\S)|(?<=\S)[*_]+(?=$|[\s.,;:!?)])/g, "$1")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .sort((a, b) => b.length - a.length)[0];
  if (!part || part.length < 12) return url;
  const words = part.split(" ");
  const start = enc(words.slice(0, EDGE_WORDS + 2).join(" "));
  const directive =
    words.length > EDGE_WORDS * 2 + 2
      ? `${enc(words.slice(0, EDGE_WORDS).join(" "))},${enc(words.slice(-EDGE_WORDS).join(" "))}&text=${start}`
      : `${enc(part)}&text=${start}`;
  return `${url}${url.includes("#") ? "" : "#"}:~:text=${directive}`;
}
