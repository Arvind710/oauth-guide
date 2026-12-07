/**
 * Error-string normalisation and matching for error lookup (A23, EC-E09).
 * Keeps error codes (403, AADSTS16000); removes per-request noise.
 */
const NOISE: RegExp[] = [
  /\b(?:trace|correlation|request|session)\s*id\s*[:=]?\s*[\w-]+/gi,
  /\btimestamp\s*[:=]?\s*[\d\-:.tz ]+/gi,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, // UUIDs
  /\b[0-9a-f]{16,}\b/gi, // long hex IDs
  /\b\d{4}-\d{2}-\d{2}[t ][\d:.]+z?\b/gi, // ISO timestamps
];

export function normaliseError(text: string): string {
  let out = text.normalize("NFKC").toLowerCase();
  for (const pattern of NOISE) out = out.replace(pattern, " ");
  return out
    .replace(/[^\p{L}\p{N}:_.\- ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "to",
  "of",
  "and",
  "or",
  "is",
  "be",
  "for",
  "in",
  "on",
  "this",
  "that",
  "error",
]);

/** "uris" and "uri", "scopes" and "scope" are the same token; codes are kept as they are. */
const stem = (t: string) => (/^[a-z]{4,}s$/.test(t) && !/ss$/.test(t) ? t.slice(0, -1) : t);

export function errorTokens(text: string): Set<string> {
  return new Set(
    normaliseError(text)
      .split(/[\s:.]+/)
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
      .map(stem),
  );
}

/** Tokens that name one error on their own: AADSTS50011, redirect_uri_mismatch, invalid_grant, 403. */
const isCode = (t: string) => /^(?:[a-z]+\d{3,}|[a-z]+(?:_[a-z]+)+|[45]\d\d)$/.test(t);

export interface ErrorMatch<T> {
  item: T;
  score: number;
  exact: boolean;
}

/**
 * Exact normalised match first; otherwise the overlap coefficient (shared
 * tokens / smaller token set) at or above `threshold`, best first. The overlap
 * coefficient handles both a short code against a long stored message and a
 * long pasted error against a short stored one. Corpus is small: linear scan.
 */
export function matchError<T>(
  query: string,
  entries: ReadonlyArray<{ error: string; item: T }>,
  threshold = 0.6,
): ErrorMatch<T>[] {
  const q = normaliseError(query);
  if (!q) return [];
  // Exact, or a whole stored error inside a longer paste (a log, a full error page).
  const exact = entries
    .filter((e) => {
      const n = normaliseError(e.error);
      return n === q || (n.length >= 12 && q.includes(n));
    })
    .map((e) => ({ item: e.item, score: 1, exact: true }));
  if (exact.length > 0) return exact;

  const qt = errorTokens(query);
  if (qt.size === 0) return [];
  return entries
    .map((e) => {
      const et = errorTokens(e.error);
      const sharedTokens = [...qt].filter((t) => et.has(t));
      const smaller = Math.min(qt.size, et.size);
      const overlap = smaller === 0 ? 0 : sharedTokens.length / smaller;
      // A shared error code is strong evidence even in a long paste; a shared status alone (403) is not.
      const code = sharedTokens.some((t) => isCode(t) && !/^\d+$/.test(t));
      return { item: e.item, score: code ? Math.max(overlap, 0.8) : overlap, exact: false };
    })
    .filter((m) => m.score >= threshold)
    .sort((a, b) => b.score - a.score);
}
