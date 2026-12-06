import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { env, type Env } from "@/lib/env";
import { store, type Store } from "@/lib/store";
import { RedisStore } from "@/lib/store/redis";
import { keys, TTL } from "@/lib/store/keys";

/**
 * Abuse limits (A10). Viewing library or cached guides is never limited;
 * only actions that call the model are.
 */
/** labchat: the timeline guide copilot, kept apart from the earlier copilot so one can't use up the other. */
export type LimitKind = "gen" | "chat" | "labchat" | "fb";

export interface LimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  /** Unix time in milliseconds when the window frees a slot. */
  reset: number;
}

export interface RateLimiter {
  limit(identifier: string): Promise<LimitResult>;
}

const HOUR_MS = 60 * 60 * 1000;

export function limitFor(kind: LimitKind, e: Env = env()): number {
  if (kind === "gen") return e.GEN_PER_IP_PER_HOUR;
  if (kind === "chat" || kind === "labchat") return e.CHAT_PER_IP_PER_HOUR;
  return 20;
}

/** Sliding one-hour window kept in process memory (fallback, EC-H01). */
export class MemoryRateLimiter implements RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs = HOUR_MS,
    private readonly now: () => number = Date.now,
  ) {}

  async limit(identifier: string): Promise<LimitResult> {
    const now = this.now();
    const recent = (this.hits.get(identifier) ?? []).filter((t) => t > now - this.windowMs);
    const success = recent.length < this.max;
    if (success) recent.push(now);
    this.hits.set(identifier, recent);
    return {
      success,
      limit: this.max,
      remaining: Math.max(0, this.max - recent.length),
      reset: (recent[0] ?? now) + this.windowMs,
    };
  }
}

const limiters = new Map<LimitKind, RateLimiter>();

export function rateLimiter(kind: LimitKind, s: Store = store()): RateLimiter {
  let limiter = limiters.get(kind);
  if (!limiter) {
    const max = limitFor(kind);
    limiter =
      s instanceof RedisStore
        ? new Ratelimit({
            redis: s.client,
            limiter: Ratelimit.slidingWindow(max, "1 h"),
            prefix: keys.rateLimitPrefix(kind),
          })
        : new MemoryRateLimiter(max);
    limiters.set(kind, limiter);
  }
  return limiter;
}

/** Global daily generation cap (A10, EC-I02). Counts per UTC day. */
export async function consumeDailyCap(
  s: Store = store(),
  max: number = env().GEN_PER_DAY,
  now: Date = new Date(),
): Promise<LimitResult> {
  const date = now.toISOString().slice(0, 10);
  const used = await s.incr(keys.dailyCap(date), TTL.dailyCap);
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return { success: used <= max, limit: max, remaining: Math.max(0, max - used), reset: nextMidnight };
}

/**
 * Client IP from the platform's forwarding header, or `local` when absent
 * (EC-I04). Raw IPs are never stored: only the salted hash is used as a key.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "local";
}

export function hashIp(ip: string, salt: string = env().IP_HASH_SALT ?? ""): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}
