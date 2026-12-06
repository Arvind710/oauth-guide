import type { Store } from "./types";

type Entry = { value: unknown; expiresAt?: number };

/**
 * Process-memory store used when Redis is not configured (A35, EC-H01).
 * Data is lost on restart and is not shared between server instances.
 */
export class MemoryStore implements Store {
  readonly persistent = false;
  private readonly data = new Map<string, Entry>();

  constructor(private readonly now: () => number = Date.now) {}

  private read(key: string): Entry | undefined {
    const entry = this.data.get(key);
    if (entry?.expiresAt !== undefined && entry.expiresAt <= this.now()) {
      this.data.delete(key);
      return undefined;
    }
    return entry;
  }

  private expiry(ttlSeconds?: number) {
    return ttlSeconds === undefined ? undefined : this.now() + ttlSeconds * 1000;
  }

  async get<T>(key: string) {
    const entry = this.read(key);
    return entry ? (structuredClone(entry.value) as T) : null;
  }

  async set(key: string, value: unknown, options?: { ttlSeconds?: number }) {
    this.data.set(key, { value: structuredClone(value), expiresAt: this.expiry(options?.ttlSeconds) });
  }

  async setIfAbsent(key: string, value: unknown, ttlSeconds: number) {
    if (this.read(key)) return false;
    await this.set(key, value, { ttlSeconds });
    return true;
  }

  async del(key: string) {
    this.data.delete(key);
  }

  async append(key: string, value: unknown, ttlSeconds?: number) {
    const list = (this.read(key)?.value as unknown[] | undefined) ?? [];
    list.push(structuredClone(value));
    this.data.set(key, { value: list, expiresAt: this.expiry(ttlSeconds) ?? this.read(key)?.expiresAt });
    return list.length;
  }

  async range<T>(key: string, start = 0) {
    const list = (this.read(key)?.value as T[] | undefined) ?? [];
    return structuredClone(list.slice(start));
  }

  async incr(key: string, ttlSeconds?: number) {
    const entry = this.read(key);
    const next = ((entry?.value as number | undefined) ?? 0) + 1;
    this.data.set(key, { value: next, expiresAt: entry ? entry.expiresAt : this.expiry(ttlSeconds) });
    return next;
  }

  async hincr(key: string, field: string, by = 1) {
    const hash = (this.read(key)?.value as Record<string, number> | undefined) ?? {};
    hash[field] = (hash[field] ?? 0) + by;
    this.data.set(key, { value: hash, expiresAt: this.read(key)?.expiresAt });
    return hash[field];
  }

  async hgetall(key: string) {
    return { ...((this.read(key)?.value as Record<string, number> | undefined) ?? {}) };
  }

  async sadd(key: string, member: string) {
    const set = new Set((this.read(key)?.value as string[] | undefined) ?? []);
    set.add(member);
    this.data.set(key, { value: [...set], expiresAt: this.read(key)?.expiresAt });
  }

  async smembers(key: string) {
    return [...((this.read(key)?.value as string[] | undefined) ?? [])];
  }

  async srem(key: string, member: string) {
    const left = ((this.read(key)?.value as string[] | undefined) ?? []).filter((m) => m !== member);
    this.data.set(key, { value: left, expiresAt: this.read(key)?.expiresAt });
  }
}
