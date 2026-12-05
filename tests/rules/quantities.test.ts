import { describe, expect, it } from "vitest";
import { findQuantities, hasQuantity } from "@/lib/rules/quantities";

describe("quantity detection", () => {
  it.each([
    "Verification takes 4–6 weeks.",
    "Review usually finishes in 3 to 5 business days.",
    "The assessment costs $540.",
    "Fees start at 75 USD.",
    "Unverified apps are capped at 100 users.",
    "Tokens expire after 7 days.",
    "Revenue share is 15%.",
    "Expect two weeks of back-and-forth.",
    "Registration takes 2 minutes.",
  ])("finds a quantity in: %s", (text) => {
    expect(hasQuantity(text)).toBe(true);
  });

  it.each([
    "Use OAuth 2.0 with PKCE.",
    "The v3 callback URI is required.",
    "Users see Error 403: access_denied.",
    "AADSTS16000 means the account type is wrong.",
    "Enable the Gmail API v1 first.",
    "Publish a homepage on your own domain.",
  ])("finds no quantity in: %s", (text) => {
    expect(hasQuantity(text)).toBe(false);
  });

  it("returns every match", () => {
    expect(findQuantities("Costs $15 and takes 3 days for 100 users.")).toEqual(["3 days", "100 users", "$15"]);
  });
});
