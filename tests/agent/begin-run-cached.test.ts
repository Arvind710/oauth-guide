import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("@/lib/env", async (orig) => ({ ...(await orig<object>()), hasAnthropic: () => true }));
// The limits are used up for the day.
vi.mock("@/lib/ratelimit", async (orig) => ({
  ...(await orig<object>()),
  rateLimiter: () => ({ limit: async () => ({ success: true }) }),
  consumeDailyCap: async () => ({ success: false }),
}));
vi.mock("@/lib/agent/run", () => ({
  startRun: async () => ({ runId: "r1", done: Promise.resolve({ guide: null }) }),
}));

const { beginRun } = await import("@/lib/agent/begin-run");
const { MemoryStore } = await import("@/lib/store/memory");
const { keys } = await import("@/lib/store/keys");

describe("a stored guide opens even when today's runs are used up", () => {
  it("doesn't count a fresh stored guide against the limits", async () => {
    const s = new MemoryStore();
    await s.set(keys.guideLatest("acme"), "v1");
    await s.set(keys.guideVersion("acme", "v1"), { meta: { generatedAt: new Date().toISOString() } });
    expect((await beginRun({ query: "Acme", inputs: {} } as never, new Headers(), s)).ok).toBe(true);
  });
  it("still applies the limits to a new app, a stale guide and a regeneration", async () => {
    const s = new MemoryStore();
    await s.set(keys.guideLatest("old"), "v1");
    await s.set(keys.guideVersion("old", "v1"), { meta: { generatedAt: "2026-01-01T00:00:00Z" } });
    await s.set(keys.guideLatest("acme"), "v1");
    await s.set(keys.guideVersion("acme", "v1"), { meta: { generatedAt: new Date().toISOString() } });
    for (const body of [{ query: "Newco" }, { query: "Old" }, { query: "Acme", regenerate: true }])
      expect(await beginRun({ inputs: {}, ...body } as never, new Headers(), s)).toMatchObject({
        ok: false,
        status: 429,
      });
  });
});
