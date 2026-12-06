import { describe, expect, it } from "vitest";
import { quoteLink } from "@/lib/text-fragment";

describe("quoteLink: open a source at the quoted sentence", () => {
  it("uses the first and last words of a long quote, encoding dashes and commas", () => {
    expect(
      quoteLink(
        "https://docs.example.com/oauth",
        "Apps that request restricted scopes must complete a security assessment, re-run every 12 months.",
      ),
    ).toBe(
      "https://docs.example.com/oauth#:~:text=Apps%20that%20request%20restricted,re%2Drun%20every%2012%20months.&text=Apps%20that%20request%20restricted%20scopes%20must",
    );
  });

  it("keeps a short quote whole, and adds to an existing anchor", () => {
    expect(quoteLink("https://x.dev/a#tokens", "Tokens expire after one hour.")).toBe(
      "https://x.dev/a#tokens:~:text=Tokens%20expire%20after%20one%20hour.&text=Tokens%20expire%20after%20one%20hour.",
    );
  });

  it("uses the longest part of an elided quote, and leaves the link alone without a usable quote", () => {
    expect(quoteLink("https://x.dev", "Short. … The callback URL must match exactly what you registered")).toContain(
      "text=The%20callback%20URL%20must%20match%20exactly%20what%20you%20registered",
    );
    expect(quoteLink("https://x.dev", "")).toBe("https://x.dev");
    const own = "https://github.com/someone/oauth-guide/blob/main/docs/evidence/hands-on/github.md#gh2";
    expect(quoteLink(own, "Observed first-hand: registering took about 2 minutes")).toBe(own);
    expect(quoteLink("https://x.dev", "ok")).toBe("https://x.dev");
  });
});
