/**
 * Every storage key, in one place (architecture §8). Nothing else builds keys.
 */
export const TTL = {
  runEvents: 24 * 60 * 60,
  runMeta: 24 * 60 * 60,
  dailyCap: 48 * 60 * 60,
  runLock: 300,
} as const;

export const keys = {
  guideLatest: (slug: string) => `guide:${slug}:latest`,
  guideVersion: (slug: string, version: string) => `guide:${slug}:${version}`,
  guideVersions: (slug: string) => `guide:${slug}:versions`,
  /** Set of slugs with at least one live guide (home page list, llms.txt). */
  guideIndex: "guides:index",
  runEvents: (runId: string) => `run:${runId}:events`,
  runMeta: (runId: string) => `run:${runId}:meta`,
  runLock: (slug: string, inputsHash: string) => `lock:${slug}:${inputsHash}`,
  rateLimitPrefix: (kind: "gen" | "chat" | "labchat" | "fb") => `rl:${kind}`,
  /** `date` is a UTC calendar date, YYYY-MM-DD. */
  dailyCap: (date: string) => `cap:${date}`,
  feedback: (slug: string, version: string) => `fb:${slug}:${version}`,
  /** "How long did this take you?" counts and sums per step (lib/lab/timing.ts). */
  timing: (slug: string) => `timing:${slug}`,
  errorIndex: (normalisedError: string) => `err:${normalisedError}`,
  /** Set of JSON {error, slug, version, claimId}: the corpus for fuzzy error lookup (A23). */
  errorCorpus: "err:all",
  /** Last source check of a guide (lib/health/quotes.ts), and the weekly lock that limits it. */
  quoteHealth: (slug: string) => `health:quotes:${slug}`,
  quoteHealthLock: (slug: string) => `health:quotes:${slug}:lock`,
} as const;
