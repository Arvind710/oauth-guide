import { afterEach, describe, expect, it, vi } from "vitest";
import { CANONICAL_URL, siteUrl } from "@/lib/site";

describe("siteUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the published domain on Vercel, not the shortest production domain", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "oauth-path-seven.vercel.app");
    expect(siteUrl()).toBe(CANONICAL_URL);
  });

  it("lets SITE_URL override, without a trailing slash", () => {
    vi.stubEnv("SITE_URL", "https://example.test/");
    expect(siteUrl()).toBe("https://example.test");
  });
});
