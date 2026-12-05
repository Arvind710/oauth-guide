import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store/memory";

function clock(start = 0) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe("MemoryStore", () => {
  it("round-trips values and isolates callers from mutation", async () => {
    const s = new MemoryStore();
    const value = { a: [1, 2] };
    await s.set("k", value);
    value.a.push(3);
    const read = await s.get<{ a: number[] }>("k");
    expect(read).toEqual({ a: [1, 2] });
    read!.a.push(9);
    expect(await s.get("k")).toEqual({ a: [1, 2] });
  });

  it("returns null for missing keys and after deletion", async () => {
    const s = new MemoryStore();
    expect(await s.get("missing")).toBeNull();
    await s.set("k", 1);
    await s.del("k");
    expect(await s.get("k")).toBeNull();
  });

  it("expires keys after their TTL", async () => {
    const c = clock();
    const s = new MemoryStore(c.now);
    await s.set("k", "v", { ttlSeconds: 10 });
    c.advance(9_999);
    expect(await s.get("k")).toBe("v");
    c.advance(1);
    expect(await s.get("k")).toBeNull();
  });

  it("sets only when absent, and again after expiry (run lock, EC-G02)", async () => {
    const c = clock();
    const s = new MemoryStore(c.now);
    expect(await s.setIfAbsent("lock", "run-1", 300)).toBe(true);
    expect(await s.setIfAbsent("lock", "run-2", 300)).toBe(false);
    expect(await s.get("lock")).toBe("run-1");
    c.advance(300_000);
    expect(await s.setIfAbsent("lock", "run-2", 300)).toBe(true);
  });

  it("appends to lists and reads from an offset (event replay)", async () => {
    const s = new MemoryStore();
    expect(await s.append("events", { n: 1 })).toBe(1);
    expect(await s.append("events", { n: 2 })).toBe(2);
    await s.append("events", { n: 3 });
    expect(await s.range("events")).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
    expect(await s.range("events", 2)).toEqual([{ n: 3 }]);
    expect(await s.range("none")).toEqual([]);
  });

  it("keeps a counter's TTL from its first increment", async () => {
    const c = clock();
    const s = new MemoryStore(c.now);
    expect(await s.incr("cap", 10)).toBe(1);
    c.advance(5_000);
    expect(await s.incr("cap", 10)).toBe(2);
    c.advance(5_000);
    expect(await s.incr("cap", 10)).toBe(1);
  });

  it("increments hash fields and stores set members once", async () => {
    const s = new MemoryStore();
    await s.hincr("fb", "public:true");
    await s.hincr("fb", "public:true");
    await s.hincr("fb", "testing:false", 3);
    expect(await s.hgetall("fb")).toEqual({ "public:true": 2, "testing:false": 3 });
    await s.sadd("err", "a");
    await s.sadd("err", "a");
    await s.sadd("err", "b");
    expect((await s.smembers("err")).sort()).toEqual(["a", "b"]);
  });

  it("is marked as not persistent", () => {
    expect(new MemoryStore().persistent).toBe(false);
  });
});
