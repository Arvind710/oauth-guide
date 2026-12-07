import { describe, expect, it } from "vitest";
import { matchError } from "@/lib/rules/errors";

const entries = [
  { error: "AADSTS50011: The redirect URI specified in the request does not match", item: "aad" },
  { error: "Error 400: redirect_uri_mismatch", item: "google-redirect" },
  { error: "Error 403: access_denied", item: "denied" },
  { error: "The scopes requested are invalid", item: "scopes" },
];

describe("error matching for the copilot (plan 4)", () => {
  it("finds a stored error inside a long pasted log", () => {
    const log = `[12:01] POST /callback\n  Traceback…\n  Error 400: redirect_uri_mismatch\n  request id: 9f3c2a`;
    const m = matchError(log, entries, 0.5);
    expect(m[0]).toMatchObject({ item: "google-redirect", exact: true });
  });

  it("a shared error code is enough, even in a long message", () => {
    const m = matchError(
      "Sign in failed. AADSTS50011 was returned for app 1234 while trying the login with my tenant and personal account",
      entries,
      0.5,
    );
    expect(m[0].item).toBe("aad");
  });

  it("a bare status code alone is not strong evidence", () => {
    const m = matchError("Our webhook returned 403 to the partner after the deploy on Friday night", entries, 0.5);
    expect(m.find((x) => x.item === "denied")?.score ?? 0).toBeLessThan(0.8);
  });

  it("plurals match", () => {
    expect(matchError("invalid scope requested", entries, 0.5)[0].item).toBe("scopes");
  });
});
