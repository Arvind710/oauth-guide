import { describe, expect, it } from "vitest";
import { securityHeaders } from "@/lib/security-headers";

const get = (env: string | undefined, key: string) =>
  securityHeaders(env, false).find((h) => h.key === key)?.value ?? "";

describe("security headers (EC-R08)", () => {
  it("set HSTS, nosniff, no framing and a strict CSP in production", () => {
    expect(get("production", "Strict-Transport-Security")).toMatch(/max-age=\d{8}/);
    expect(get("production", "X-Content-Type-Options")).toBe("nosniff");
    expect(get("production", "X-Frame-Options")).toBe("DENY");
    const csp = get("production", "Content-Security-Policy");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toMatch(/script-src 'self' 'unsafe-inline'(;|$)/);
    expect(csp).not.toContain("vercel.live");
    expect(csp).not.toContain("unsafe-eval");
  });
  it("allow Vercel's toolbar on previews only", () => {
    expect(get("preview", "Content-Security-Policy")).toContain("https://vercel.live");
  });
});
