import { describe, expect, it } from "vitest";
import { hasAnthropic, hasRedis, parseEnv, redisConfig } from "@/lib/env";

describe("parseEnv", () => {
  it("accepts an empty environment (read-only mode) with default limits", () => {
    const e = parseEnv({});
    expect(hasAnthropic(e)).toBe(false);
    expect(hasRedis(e)).toBe(false);
    expect([e.GEN_PER_IP_PER_HOUR, e.GEN_PER_DAY, e.CHAT_PER_IP_PER_HOUR]).toEqual([5, 100, 30]);
  });

  it("treats empty strings as unset", () => {
    expect(hasAnthropic(parseEnv({ ANTHROPIC_API_KEY: "" }))).toBe(false);
    expect(hasAnthropic(parseEnv({ ANTHROPIC_API_KEY: "   " }))).toBe(false);
  });

  it("detects a configured key without exposing it", () => {
    expect(hasAnthropic(parseEnv({ ANTHROPIC_API_KEY: "test-key" }))).toBe(true);
  });

  it("reads Redis from Upstash names or Vercel Marketplace names", () => {
    const upstash = parseEnv({ UPSTASH_REDIS_REST_URL: "https://a.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t1" });
    const marketplace = parseEnv({ KV_REST_API_URL: "https://b.upstash.io", KV_REST_API_TOKEN: "t2" });
    expect(redisConfig(upstash)).toEqual({ url: "https://a.upstash.io", token: "t1" });
    expect(redisConfig(marketplace)).toEqual({ url: "https://b.upstash.io", token: "t2" });
  });

  it("requires both a Redis URL and a token", () => {
    expect(hasRedis(parseEnv({ UPSTASH_REDIS_REST_URL: "https://a.upstash.io" }))).toBe(false);
  });

  it("coerces numeric limits", () => {
    expect(parseEnv({ GEN_PER_DAY: "50" }).GEN_PER_DAY).toBe(50);
  });

  it("names invalid variables without printing their values", () => {
    const secret = "not-a-url-but-maybe-secret";
    expect(() => parseEnv({ UPSTASH_REDIS_REST_URL: secret, GEN_PER_DAY: "-1" })).toThrowError(
      /UPSTASH_REDIS_REST_URL, GEN_PER_DAY/,
    );
    try {
      parseEnv({ UPSTASH_REDIS_REST_URL: secret });
    } catch (error) {
      expect(String(error)).not.toContain(secret);
    }
  });
});
