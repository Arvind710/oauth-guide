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

export function errorTokens(text: string): Set<string> {
  return new Set(
    normaliseError(text)
      .split(/[\s:.]+/)
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t)),
  );
}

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
  const exact = entries
    .filter((e) => normaliseError(e.error) === q)
    .map((e) => ({ item: e.item, score: 1, exact: true }));
  if (exact.length > 0) return exact;

  const qt = errorTokens(query);
  if (qt.size === 0) return [];
  return entries
    .map((e) => {
      const et = errorTokens(e.error);
      const shared = [...qt].filter((t) => et.has(t)).length;
      const smaller = Math.min(qt.size, et.size);
      return { item: e.item, score: smaller === 0 ? 0 : shared / smaller, exact: false };
    })
    .filter((m) => m.score >= threshold)
    .sort((a, b) => b.score - a.score);
}
