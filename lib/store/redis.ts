import { Redis } from "@upstash/redis";
import type { Store } from "./types";

/** Upstash Redis adapter (A4). The client serialises values as JSON. */
export class RedisStore implements Store {
  readonly persistent = true;

  constructor(readonly client: Redis) {}

  async get<T>(key: string) {
    return (await this.client.get<T>(key)) ?? null;
  }

  async set(key: string, value: unknown, options?: { ttlSeconds?: number }) {
    if (options?.ttlSeconds !== undefined) await this.client.set(key, value, { ex: options.ttlSeconds });
    else await this.client.set(key, value);
  }

  async setIfAbsent(key: string, value: unknown, ttlSeconds: number) {
    return (await this.client.set(key, value, { nx: true, ex: ttlSeconds })) === "OK";
  }

  async del(key: string) {
    await this.client.del(key);
  }

  async append(key: string, value: unknown, ttlSeconds?: number) {
    const pipeline = this.client.pipeline().rpush(key, value);
    if (ttlSeconds !== undefined) pipeline.expire(key, ttlSeconds);
    const [length] = await pipeline.exec<[number, ...unknown[]]>();
    return length;
  }

  async range<T>(key: string, start = 0) {
    return this.client.lrange<T>(key, start, -1);
  }

  async incr(key: string, ttlSeconds?: number) {
    const value = await this.client.incr(key);
    if (value === 1 && ttlSeconds !== undefined) await this.client.expire(key, ttlSeconds);
    return value;
  }

  async hincr(key: string, field: string, by = 1) {
    return this.client.hincrby(key, field, by);
  }

  async hgetall(key: string) {
    const hash = await this.client.hgetall<Record<string, number>>(key);
    return hash ?? {};
  }

  async sadd(key: string, member: string) {
    await this.client.sadd(key, member);
  }

  async smembers(key: string) {
    return this.client.smembers(key);
  }

  async srem(key: string, member: string) {
    await this.client.srem(key, member);
  }
}
