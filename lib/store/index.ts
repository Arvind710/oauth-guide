import { Redis } from "@upstash/redis";
import { redisConfig } from "@/lib/env";
import { MemoryStore } from "./memory";
import { RedisStore } from "./redis";
import type { Store } from "./types";

export type { Store } from "./types";

let instance: Store | undefined;

/** Redis when configured, otherwise the in-memory fallback (A35, EC-H01). */
export function store(): Store {
  if (!instance) {
    const config = redisConfig();
    instance = config ? new RedisStore(new Redis(config)) : new MemoryStore();
  }
  return instance;
}
