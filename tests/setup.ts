import { vi } from "vitest";

// Outside Next.js, cache tags and lifetimes mean nothing; `cacheTag()` would throw.
vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  cacheTag: () => undefined,
  cacheLife: () => undefined,
}));
