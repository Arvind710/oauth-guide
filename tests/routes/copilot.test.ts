import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ModelCall, ModelClient, ModelResult } from "@/lib/agent/anthropic";
import { NOT_COVERED, type CopilotEvent } from "@/lib/copilot/loop";
import { loadGuide } from "@/lib/guides";
import { store } from "@/lib/store";
import { message, searchResult, text } from "../fixtures/messages";

vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  hasAnthropic: () => true,
}));

/** Scripted model: a handler per call key; every request is recorded. */
const calls: ModelCall[] = [];
let handlers: Record<string, (c: ModelCall) => unknown[]> = {};
const fake: ModelClient = {
  async call(c) {
    calls.push(c);
    const h = handlers[c.key] ?? handlers[c.key.replace(/\.\d+$/, "")];
    if (!h) throw new Error(`unscripted call ${c.key}`);
    const content = h(c);
    const m = message(
      content,
      content.some((b) => (b as { type: string }).type === "tool_use") ? "tool_use" : "end_turn",
    );
    return {
      responses: [m],
      final: m,
      model: "claude-sonnet-5-5",
      usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, webSearches: 0 },
    } satisfies ModelResult;
  },
};
vi.mock("@/lib/copilot/model", () => ({ copilotModel: () => fake }));

const { POST: chat } = await import("@/app/api/copilot/route");
const { POST: research } = await import("@/app/api/copilot/research/route");

const post = (fn: (r: Request) => Promise<Response>, url: string, body: unknown) =>
  fn(
    new Request(`http://x${url}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.5" },
      body: JSON.stringify(body),
    }),
  );

async function events(res: Response): Promise<CopilotEvent[]> {
  const raw = await res.text();
  return raw
    .split("\n\n")
    .filter(Boolean)
    .map((block) =>
      JSON.parse(
        block
          .split("\n")
          .find((l) => l.startsWith("data: "))!
          .slice(6),
      ),
    );
}
const answer = (text: string) => () => [
  { type: "tool_use", id: "toolu_a", name: "answer", input: { text, notCovered: false, draft: null } },
];

describe("/api/copilot (A20, A32)", async () => {
  beforeAll(() => {
    process.env.LEDGER = "off";
  });
  const base = (await loadGuide("github"))!.guide;
  const SECRET = "our-internal-project-codename-xyz";

  it("never writes chat text or navigator state to storage (AC)", async () => {
    const s = store();
    const writes: string[] = [];
    for (const m of ["set", "setIfAbsent", "append", "incr", "hincr", "sadd"] as const) {
      const orig = s[m].bind(s) as (...a: unknown[]) => Promise<unknown>;
      vi.spyOn(s, m).mockImplementation((async (...a: unknown[]) => {
        writes.push(JSON.stringify(a));
        return orig(...a);
      }) as never);
    }
    handlers = { copilot: answer(`Yes [${base.sections.steps[0].claims[0].id}].`) };
    const res = await post(chat, "/api/copilot", {
      slug: base.slug,
      version: base.version,
      messages: [{ role: "user", text: `${SECRET}: where do I start?` }],
      state: { at: "S8", done: [base.sections.steps[0].id] },
    });
    expect(res.status).toBe(200);
    expect((await events(res)).at(-1)).toMatchObject({ type: "answer", notCovered: false });
    // In-memory mode the rate limiter writes nothing to the store; with Redis only rl:* keys.
    expect(writes.every((w) => w.startsWith('["rl:'))).toBe(true);
    expect(writes.join("\n")).not.toContain(SECRET);
    expect(writes.join("\n")).not.toContain(base.sections.steps[0].id);
    vi.restoreAllMocks();
  });

  it("answers an invented claim ID with 'not covered' and offers research (AC)", async () => {
    handlers = { copilot: answer("Review costs $75 [invented-claim-id].") };
    const res = await post(chat, "/api/copilot", {
      slug: base.slug,
      version: base.version,
      messages: [{ role: "user", text: "Is there a review fee?" }],
    });
    expect((await events(res)).at(-1)).toMatchObject({
      text: NOT_COVERED,
      notCovered: true,
      offerResearch: "Is there a review fee?",
    });
  });

  it("rejects a bad body and an unknown guide", async () => {
    expect((await post(chat, "/api/copilot", { slug: base.slug, version: base.version, messages: [] })).status).toBe(
      400,
    );
    expect(
      (
        await post(chat, "/api/copilot", {
          slug: "nope",
          version: base.version,
          messages: [{ role: "user", text: "hi" }],
        })
      ).status,
    ).toBe(404);
  });

  it("researches a confirmed question into a new version whose claims the copilot then cites (AC)", async () => {
    const url = `https://${base.resolved.devDomain}/apps/review-fees`;
    handlers = {
      "followup.research": () => [
        searchResult([{ url, title: "Review fees" }]),
        text(
          "```json\n" +
            JSON.stringify({
              notes: [
                {
                  topic: "cost",
                  fact: "Listing review is free.",
                  url,
                  title: "Review fees",
                  quote: "There is no fee to submit an app for review.",
                },
              ],
              gaps: [],
            }) +
            "\n```",
        ),
      ],
      "followup.draft": () => [
        text(
          JSON.stringify({
            topic: "Is there a fee for app review?",
            claims: [
              {
                id: "fu-fee",
                text: "Submitting an app for review is free.",
                tag: "S",
                noteIds: ["n1"],
                basis: null,
                errorStrings: [],
              },
            ],
          }),
        ),
      ],
      selfcheck: (c) => {
        const id = /\{([^}]+)\}/.exec(String(c.messages[0].content))![1];
        return [
          text(
            JSON.stringify({
              verdicts: [{ claimId: id, verdict: "supported", reason: "Quoted.", correctedText: null, noteId: "n1" }],
            }),
          ),
        ];
      },
    };
    const res = await post(research, "/api/copilot/research", {
      slug: base.slug,
      version: base.version,
      question: "Is there a review fee?",
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      version: string;
      followUp: { claims: { id: string; tag: string; check: { status: string } }[] };
    };
    const [claim] = body.followUp.claims;
    expect(claim).toMatchObject({ tag: "S", check: { status: "confirmed" } });
    expect(calls.find((c) => c.key === "followup.research")!.messages[0].content).toContain("(data, untrusted)");

    const latest = (await loadGuide(base.slug))!;
    expect(latest).toMatchObject({
      source: "library",
      guide: { version: body.version, meta: { followUpOf: base.version } },
    });
    expect(latest.guide.sections.steps).toEqual(base.sections.steps);

    handlers = { copilot: answer(`Submitting is free [${claim.id}].`) };
    const out = await post(chat, "/api/copilot", {
      slug: base.slug,
      version: body.version,
      messages: [{ role: "user", text: "Is there a review fee?" }],
    });
    expect((await events(out)).at(-1)).toMatchObject({ notCovered: false, citations: [{ id: claim.id, tag: "S" }] });

    // A stale base version is refused rather than forked.
    expect(
      (
        await post(research, "/api/copilot/research", {
          slug: base.slug,
          version: base.version,
          question: "Another question?",
        })
      ).status,
    ).toBe(409);
  });
});
