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
  runEvents: (runId: string) => `run:${runId}:events`,
  runMeta: (runId: string) => `run:${runId}:meta`,
  runLock: (slug: string, inputsHash: string) => `lock:${slug}:${inputsHash}`,
  rateLimitPrefix: (kind: "gen" | "chat" | "fb") => `rl:${kind}`,
  /** `date` is a UTC calendar date, YYYY-MM-DD. */
  dailyCap: (date: string) => `cap:${date}`,
  feedback: (slug: string, version: string) => `fb:${slug}:${version}`,
  errorIndex: (normalisedError: string) => `err:${normalisedError}`,
} as const;
