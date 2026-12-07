import { describe, expect, it, vi } from "vitest";

const after = vi.fn();
vi.mock("next/server", () => ({ after: (t: unknown) => after(t) }));
vi.mock("@/lib/env", async (orig) => ({ ...(await orig<object>()), hasAnthropic: () => true }));
vi.mock("@/lib/ratelimit", async (orig) => ({
  ...(await orig<object>()),
  rateLimiter: () => ({ limit: async () => ({ success: true }) }),
  consumeDailyCap: async () => ({ success: true }),
}));
vi.mock("@/lib/agent/run", () => ({
  startRun: async () => ({ runId: "r1", done: Promise.resolve({ guide: null }) }),
}));

const { beginRun } = await import("@/lib/agent/begin-run");
const { MemoryStore } = await import("@/lib/store/memory");

describe("A41: a run's save clears the guide's cache", () => {
  it("hands the run to after() as a callback, so Next carries out the revalidation it requests", async () => {
    const r = await beginRun({ query: "Acme", inputs: {} } as never, new Headers(), new MemoryStore());
    expect(r.ok).toBe(true);
    expect(after).toHaveBeenCalledTimes(1);
    expect(typeof after.mock.calls[0][0]).toBe("function");
  });
});
