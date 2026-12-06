import { describe, expect, it } from "vitest";
import { hedgeUnsupportedNumbers } from "@/lib/agent/selfcheck";
import type { EvidenceNote } from "@/lib/agent/types";
import type { Claim } from "@/lib/schema/guide";

const claim = (text: string, quote: string, url = "https://docs.slack.dev/review-guide"): Claim =>
  ({
    id: "c",
    text,
    tag: "S",
    basis: "Slack review guide",
    sources: [{ url, title: "Review guide", quote, retrievedAt: "2026-12-06" }],
    lastChecked: "2026-12-06",
    check: { status: "confirmed" },
  }) as Claim;

const note = (quote: string, url = "https://docs.slack.dev/review-guide"): EvidenceNote => ({
  id: "n1",
  kind: "official",
  topic: "review",
  fact: "",
  url,
  title: "Review guide",
  quote,
});

describe("number pass (LE-2)", () => {
  it("adds a quote from a note on a cited page that contains the number", () => {
    const c = claim("An active workspace was used in the last 28 days.", "installed on 10 or more active workspaces");
    const r = hedgeUnsupportedNumbers(
      [c],
      [note("An active workspace is a workspace that has been used in the past 28 days.")],
    );
    expect(r).toEqual({ requoted: 1, hedged: 0 });
    expect(c.tag).toBe("S");
    expect(c.sources).toHaveLength(2);
  });

  it("hedges when no note on a cited page has the number (Xero, held-out run)", () => {
    const c = claim("Other blogs give 25 connections per app.", "five connections", "https://www.maesn.com/blog/x");
    const r = hedgeUnsupportedNumbers([c], [note("up to 25 connections", "https://other.example/blog")]);
    expect(r).toEqual({ requoted: 0, hedged: 1 });
    expect(c.tag).toBe("?");
    expect(c.check.status).toBe("downgraded");
  });

  it("reads spelled-out numbers and hyphenated quantities", () => {
    const five = claim("Development Mode allows only 5 users.", "limiting each app to only five users");
    const tenDay = claim("One developer waited a 10-day period.", "it took two weeks");
    expect(hedgeUnsupportedNumbers([five, tenDay])).toEqual({ requoted: 0, hedged: 1 });
    expect(five.tag).toBe("S");
    expect(tenDay.tag).toBe("?");
  });
});
