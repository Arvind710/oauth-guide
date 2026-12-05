import { describe, expect, it } from "vitest";
import { errorTokens, matchError, normaliseError } from "@/lib/rules/errors";

describe("normaliseError (A23, EC-E09)", () => {
  it("lower-cases, collapses whitespace and keeps error codes", () => {
    expect(normaliseError("  Error 403:   ACCESS_DENIED ")).toBe("error 403: access_denied");
    expect(normaliseError("AADSTS16000: SelectUserAccount")).toBe("aadsts16000: selectuseraccount");
  });

  it("removes request IDs, trace IDs, UUIDs, long hex IDs and timestamps", () => {
    const raw =
      "AADSTS16000: SelectUserAccount. Trace ID: 0f3c2b1a-1111-2222-3333-444455556666 Correlation ID: 9f8e7d6c-aaaa-bbbb-cccc-ddddeeeeffff Timestamp: 2026-12-05 10:01:02Z";
    expect(normaliseError(raw)).toBe("aadsts16000: selectuseraccount.");
    expect(normaliseError("failed request 7f3a9c2e1b4d5f6a8e9c")).toBe("failed request");
  });

  it("drops stopwords and single characters from tokens", () => {
    expect([...errorTokens("Error 403: access_denied for the app")]).toEqual(["403", "access_denied", "app"]);
  });
});

describe("matchError", () => {
  const entries = [
    { error: "Error 403: access_denied", item: "google-403" },
    { error: "AADSTS16000: SelectUserAccount - This is a test error message", item: "ms-16000" },
    { error: "redirect_uri_mismatch", item: "redirect" },
  ];

  it("matches exactly after normalisation", () => {
    expect(matchError("error 403:  ACCESS_DENIED", entries)).toEqual([{ item: "google-403", score: 1, exact: true }]);
  });

  it("matches a short code against a long stored message", () => {
    expect(matchError("AADSTS16000", entries)[0]?.item).toBe("ms-16000");
  });

  it("matches a long pasted error against a short stored one", () => {
    const pasted =
      "Access blocked: this app's request is invalid. Error 403: access_denied. Request details: flowName=GeneralOAuthFlow";
    expect(matchError(pasted, entries)[0]?.item).toBe("google-403");
  });

  it("returns nothing for unrelated or empty input", () => {
    expect(matchError("database connection refused", entries)).toEqual([]);
    expect(matchError("   ", entries)).toEqual([]);
  });
});
