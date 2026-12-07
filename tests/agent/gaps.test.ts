import { describe, expect, it } from "vitest";
import type { ModelClient } from "@/lib/agent/anthropic";
import { fillGaps, missingFacts } from "@/lib/agent/gaps";
import type { ResearchResult } from "@/lib/agent/research";
import type { ResolveOutput } from "@/lib/agent/types";

type Note = ResearchResult["notes"][number];
const n = (o: Partial<Note>): Note => ({
  id: "n1",
  kind: "official",
  topic: "registration",
  fact: "f",
  url: "https://developers.acme.com/docs/oauth",
  title: "t",
  quote: "q",
  ...o,
});

const full: Note[] = [
  n({ quote: 'Click "New app" under Settings › Developer' }),
  n({ quote: "Your client ID appears on the app page." }),
  n({ url: "https://developers.acme.com/console/apps/new", quote: "Create an app" }),
  n({ topic: "tokens", quote: "Authorize at /oauth/authorize; exchange at /oauth/token." }),
  n({ topic: "tokens", quote: "Test the token with GET https://api.acme.example/v1/me." }),
  n({ topic: "review", quote: "Public apps are reviewed within 5 business days." }),
  n({ topic: "errors", kind: "reported", quote: "invalid_grant" }),
  n({ topic: "errors", kind: "reported", quote: "redirect_uri_mismatch" }),
];

describe("missing facts (plan 1e)", () => {
  it("asks for nothing when the notes cover what a guide needs", () => {
    expect(missingFacts(full)).toEqual([]);
  });

  it("names each missing fact", () => {
    const topics = missingFacts([n({ quote: "Apps let you integrate." })]).map((m) => m.topic);
    expect(topics.filter((t) => t === "registration")).toHaveLength(3);
    expect(topics).toEqual(expect.arrayContaining(["tokens", "review", "wait", "errors"]));
  });

  it("a reported page doesn't count for the console facts", () => {
    const reported = full.map((x) => (x.topic === "registration" ? { ...x, kind: "reported" as const } : x));
    expect(missingFacts(reported).filter((m) => m.topic === "registration")).toHaveLength(3);
  });
});

describe("fillGaps", () => {
  const r = {
    product: "Acme",
    provider: "Acme",
    devDocsUrl: "https://developers.acme.com/docs",
    officialDomains: ["developers.acme.com"],
  } as ResolveOutput;
  const base: ResearchResult = {
    notes: full.slice(0, 1),
    gaps: [],
    dropped: 0,
    toolErrors: [],
    seen: [],
    failures: [],
  };

  it("makes no call when nothing is missing", async () => {
    const model: ModelClient = {
      call: async () => {
        throw new Error("should not call");
      },
    };
    const out = await fillGaps(model, r, { assumedDefaults: [] }, { ...base, notes: full });
    expect(out.added).toBe(0);
  });

  it("asks only for what is missing; keeps only notes whose page was read, numbered after the others", async () => {
    let asked = "";
    const page = "https://developers.acme.com/docs/review";
    const model: ModelClient = {
      call: async (c) => {
        asked = String(c.messages[0].content);
        const text = JSON.stringify({
          notes: [
            {
              topic: "review",
              fact: "Reviewed",
              url: page,
              title: "Review",
              quote: "Public apps are reviewed in 5 days.",
            },
            { topic: "errors", fact: "Made up", url: "https://elsewhere.example/x", title: "x", quote: "never read" },
          ],
          gaps: [],
        });
        return {
          responses: [
            {
              content: [
                {
                  type: "web_fetch_tool_result",
                  tool_use_id: "t",
                  content: { type: "web_fetch_result", url: page, content: {} },
                },
                { type: "text", text },
              ],
            },
          ],
          final: { content: [{ type: "text", text }] },
        } as never;
      },
    };
    const out = await fillGaps(model, r, { assumedDefaults: [] }, base);
    expect(asked).toContain("Still missing");
    expect(asked).toContain("review:");
    expect(asked).not.toMatch(/menu path to the page/); // that one was found
    expect(out.result.notes.map((x) => x.id)).toEqual(["n1", "n2"]);
    expect(out.added).toBe(1);
    expect(out.result.dropped).toBe(1);
  });

  it("asks for a first API call when only the OAuth endpoints are known", () => {
    const noCall = full.filter((x) => !x.quote.includes("/v1/me"));
    expect(missingFacts(noCall).some((m) => /authenticated read/.test(m.ask))).toBe(true);
  });
});
