/**
 * Storage interface shared by the Upstash Redis adapter and the in-memory
 * fallback (A4, A35). Values are JSON-serialisable. TTLs are in seconds.
 */
export interface Store {
  readonly persistent: boolean;
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, options?: { ttlSeconds?: number }): Promise<void>;
  /** Set only if the key does not exist. Returns true when the value was set. */
  setIfAbsent(key: string, value: unknown, ttlSeconds: number): Promise<boolean>;
  del(key: string): Promise<void>;
  /** Append to a list and (re)apply its TTL. Returns the new length. */
  append(key: string, value: unknown, ttlSeconds?: number): Promise<number>;
  /** Read list items from `start` (inclusive) to the end. */
  range<T>(key: string, start?: number): Promise<T[]>;
  /** Increment a counter, applying the TTL when the counter is created. */
  incr(key: string, ttlSeconds?: number): Promise<number>;
  hincr(key: string, field: string, by?: number): Promise<number>;
  hgetall(key: string): Promise<Record<string, number>>;
  sadd(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
  srem(key: string, member: string): Promise<void>;
}
