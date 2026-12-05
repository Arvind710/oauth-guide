import { describe, expect, it } from "vitest";
import { clientIp, consumeDailyCap, hashIp, MemoryRateLimiter } from "@/lib/ratelimit";
import { MemoryStore } from "@/lib/store/memory";

describe("MemoryRateLimiter (A10, EC-I01)", () => {
  it("allows up to the limit, denies the next, and frees a slot after the window", async () => {
    let now = 0;
    const limiter = new MemoryRateLimiter(2, 1_000, () => now);
    expect((await limiter.limit("ip")).success).toBe(true);
    const second = await limiter.limit("ip");
    expect(second).toMatchObject({ success: true, remaining: 0 });
    const denied = await limiter.limit("ip");
    expect(denied).toMatchObject({ success: false, remaining: 0, reset: 1_000 });
    now = 1_000;
    expect((await limiter.limit("ip")).success).toBe(true);
  });

  it("counts identifiers separately", async () => {
    const limiter = new MemoryRateLimiter(1);
    expect((await limiter.limit("a")).success).toBe(true);
    expect((await limiter.limit("b")).success).toBe(true);
    expect((await limiter.limit("a")).success).toBe(false);
  });

  it("does not count denied requests against the window", async () => {
    let now = 0;
    const limiter = new MemoryRateLimiter(1, 1_000, () => now);
    await limiter.limit("ip");
    now = 500;
    await limiter.limit("ip");
    now = 1_000;
    expect((await limiter.limit("ip")).success).toBe(true);
  });
});

describe("consumeDailyCap (A10, EC-I02)", () => {
  it("allows up to the cap per UTC day and reports the next UTC midnight", async () => {
    const s = new MemoryStore();
    const day = new Date("2026-12-05T23:00:00Z");
    expect((await consumeDailyCap(s, 2, day)).success).toBe(true);
    expect((await consumeDailyCap(s, 2, day)).success).toBe(true);
    const third = await consumeDailyCap(s, 2, day);
    expect(third.success).toBe(false);
    expect(third.reset).toBe(Date.parse("2026-12-06T00:00:00Z"));
    expect((await consumeDailyCap(s, 2, new Date("2026-12-06T00:00:01Z"))).success).toBe(true);
  });
});

describe("client IP handling (EC-I04)", () => {
  it("uses the first forwarded address, then x-real-ip, then 'local'", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("local");
  });

  it("hashes IPs with a salt and never returns the raw address", () => {
    const hashed = hashIp("203.0.113.7", "salt-one-0123456789");
    expect(hashed).not.toContain("203.0.113.7");
    expect(hashed).toHaveLength(32);
    expect(hashIp("203.0.113.7", "salt-two-0123456789")).not.toBe(hashed);
    expect(hashIp("203.0.113.7", "salt-one-0123456789")).toBe(hashed);
  });
});
