import { describe, expect, it } from "vitest";
import { docsMap, parseLlmsTxt, parseSitemap, scorePage } from "@/lib/agent/docs-map";
import type { ProbeFetch } from "@/lib/agent/probes";
import { rankVoices, voices, type Voice } from "@/lib/agent/voices";

const site =
  (pages: Record<string, string>): ProbeFetch =>
  async (url) =>
    pages[url] !== undefined ? { url, status: 200, body: pages[url] } : { url, status: 404, body: "" };

describe("docs map (plan 1c)", () => {
  it("scores OAuth setup pages over changelogs and translations", () => {
    expect(scorePage("https://docs.x.com/apps/oauth/registering-an-app")).toBeGreaterThan(5);
    expect(scorePage("https://docs.x.com/changelog/oauth")).toBeLessThan(3);
    expect(scorePage("https://docs.x.com/fr/apps/oauth")).toBeLessThan(3);
  });

  it("parses llms.txt links and sitemap locations", () => {
    expect(parseLlmsTxt("- [OAuth apps](https://docs.x.com/oauth): how\n- [Home](https://docs.x.com/)")).toHaveLength(
      2,
    );
    expect(parseSitemap("<urlset><url><loc>https://docs.x.com/a?b=1&amp;c=2</loc></url></urlset>")).toEqual([
      "https://docs.x.com/a?b=1&c=2",
    ]);
  });

  it("ranks pages from llms.txt, keeps only official domains, falls back to the sitemap", async () => {
    const llms = [
      "- [Authorizing OAuth apps](https://docs.x.com/apps/oauth/authorizing)",
      "- [Scopes for OAuth apps](https://docs.x.com/apps/oauth/scopes)",
      "- [Blog](https://docs.x.com/blog/news)",
      "- [Evil](https://evil.example/oauth)",
    ].join("\n");
    const pages = await docsMap(
      { devDocsUrl: "https://docs.x.com/start", officialDomains: ["docs.x.com"] },
      { get: site({ "https://docs.x.com/llms.txt": llms }) },
    );
    expect(pages.map((p) => p.url)).toEqual([
      "https://docs.x.com/apps/oauth/authorizing",
      "https://docs.x.com/apps/oauth/scopes",
    ]);
    const fromMap = await docsMap(
      { devDocsUrl: "https://docs.x.com/start", officialDomains: ["docs.x.com"] },
      {
        get: site({
          "https://docs.x.com/sitemap.xml":
            "<urlset><url><loc>https://docs.x.com/oauth/app-registration</loc></url></urlset>",
        }),
      },
    );
    expect(fromMap[0].url).toBe("https://docs.x.com/oauth/app-registration");
  });

  it("returns nothing when the site has no index or is down", async () => {
    expect(await docsMap({ devDocsUrl: "https://docs.x.com", officialDomains: [] }, { get: site({}) })).toEqual([]);
    expect(await docsMap({ devDocsUrl: "not a url", officialDomains: [] }, { get: site({}) })).toEqual([]);
  });
});

describe("developer voices (plan 1d)", () => {
  const now = new Date("2026-12-07");
  const v = (o: Partial<Voice>): Voice => ({
    source: "Stack Overflow",
    title: "OAuth consent screen error",
    url: `https://x/${Math.random()}`,
    date: "2026-06",
    score: 3,
    answered: true,
    ...o,
  });

  it("keeps recent OAuth threads, drops off-topic and old ones, recent and answered first", () => {
    const ranked = rankVoices(
      [
        v({ title: "How to style a button", url: "a" }),
        v({ title: "OAuth redirect_uri mismatch", date: "2020-01", url: "b" }),
        v({ title: "invalid_grant after 7 days", date: "2026-10", score: 10, url: "c" }),
        v({ title: "App verification stuck", date: "2025-02", score: 1, answered: false, url: "d" }),
      ],
      now,
    );
    expect(ranked.map((x) => x.url)).toEqual(["c", "d"]);
  });

  it("reads Stack Overflow, GitHub issues and a Discourse forum", async () => {
    const get = site({
      "https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=Acme%20oauth&site=stackoverflow&pagesize=20":
        JSON.stringify({
          items: [
            {
              title: "Acme OAuth &quot;invalid_client&quot;",
              link: "https://so/q/1",
              score: 5,
              is_answered: true,
              last_activity_date: 1_780_000_000,
            },
          ],
        }),
      [`https://api.github.com/search/issues?q=${encodeURIComponent('"Acme" oauth in:title is:issue')}&sort=reactions&order=desc&per_page=20`]:
        JSON.stringify({
          items: [
            {
              title: "Acme OAuth token refresh fails",
              html_url: "https://gh/i/2",
              updated_at: "2026-09-01T00:00:00Z",
              state: "open",
              comments: 4,
            },
          ],
        }),
      "https://community.acme.com/search.json?q=oauth%20Acme": JSON.stringify({
        topics: [
          {
            id: 7,
            slug: "app-review-taking-weeks",
            title: "App review taking weeks",
            last_posted_at: "2026-11-02",
            posts_count: 9,
            has_accepted_answer: false,
          },
        ],
      }),
    });
    const got = await voices({ product: "Acme", officialDomains: ["developers.acme.com"] }, { get, now });
    expect(got.map((x) => x.source).sort()).toEqual(["Forum", "GitHub issue", "Stack Overflow"]);
    expect(got.find((x) => x.source === "Stack Overflow")!.title).toBe('Acme OAuth "invalid_client"');
    expect(got.find((x) => x.source === "Forum")!.url).toBe("https://community.acme.com/t/app-review-taking-weeks/7");
  });
});
