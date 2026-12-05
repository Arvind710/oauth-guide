import { z } from "zod";

/**
 * Server-side environment, validated once at startup (A19).
 *
 * Every variable is optional: the app runs in read-only mode with none of them
 * (A35). Feature checks report whether a variable is set, never its value.
 */
const positiveInt = z.coerce.number().int().positive();

const schema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  UPSTASH_REDIS_REST_URL: z.url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  // Names injected by the Vercel Marketplace Upstash integration.
  KV_REST_API_URL: z.url().optional(),
  KV_REST_API_TOKEN: z.string().min(1).optional(),
  IP_HASH_SALT: z.string().min(16).optional(),
  GEN_PER_IP_PER_HOUR: positiveInt.default(5),
  GEN_PER_DAY: positiveInt.default(100),
  CHAT_PER_IP_PER_HOUR: positiveInt.default(30),
  COMPOSIO_API_KEY: z.string().min(1).optional(),
});

export type Env = z.infer<typeof schema>;

/** Treat empty strings (e.g. `KEY=` in .env files) as unset. */
function withoutEmpty(source: Record<string, string | undefined>) {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ""));
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(withoutEmpty(source));
  if (!result.success) {
    // Report variable names only; values may be secret.
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Invalid environment variables: ${names.join(", ")}`);
  }
  return result.data;
}

let cached: Env | undefined;

export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

export function redisConfig(e: Env = env()): { url: string; token: string } | undefined {
  const url = e.UPSTASH_REDIS_REST_URL ?? e.KV_REST_API_URL;
  const token = e.UPSTASH_REDIS_REST_TOKEN ?? e.KV_REST_API_TOKEN;
  return url && token ? { url, token } : undefined;
}

export const hasAnthropic = (e: Env = env()) => e.ANTHROPIC_API_KEY !== undefined;
export const hasRedis = (e: Env = env()) => redisConfig(e) !== undefined;
export const hasComposio = (e: Env = env()) => e.COMPOSIO_API_KEY !== undefined;
