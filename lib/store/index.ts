import { Redis } from "@upstash/redis";
import { redisConfig } from "@/lib/env";
import { MemoryStore } from "./memory";
import { RedisStore } from "./redis";
import type { Store } from "./types";

export type { Store } from "./types";

/**
 * One instance per process, kept on globalThis: Next.js bundles route
 * handlers and pages separately, so a module-level variable would give each
 * its own in-memory store, and a guide saved by an API route would 404 on
 * its page.
 */
const holder = globalThis as typeof globalThis & { __oauthPathStore?: Store };

/** Redis when configured, otherwise the in-memory fallback (A35, EC-H01). */
export function store(): Store {
  if (!holder.__oauthPathStore) {
    const config = redisConfig();
    holder.__oauthPathStore = config ? new RedisStore(new Redis(config)) : new MemoryStore();
  }
  return holder.__oauthPathStore;
}
