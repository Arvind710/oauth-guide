import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ModelCall, ModelClient, ModelResult } from "@/lib/agent/anthropic";
import type { CopilotEvent } from "@/lib/copilot/loop";
import { loadGuide } from "@/lib/guides";
import { loadLabGuide } from "@/lib/lab/load";
import { defaultAnswers, stepsFor } from "@/lib/lab/path";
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

const { POST: chat } = await import("@/app/api/lab/copilot/route");
const { POST: research } = await import("@/app/api/lab/research/route");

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

describe("/api/lab/copilot and /api/lab/research (A38)", async () => {
  beforeAll(() => {
    process.env.LEDGER = "off";
  });
  const g = loadLabGuide("gmail")!;
  const answers = defaultAnswers(g);
  const steps = stepsFor(g, answers).flatMap((p) => p.steps);
  const claimId = steps.flatMap((s) => s.claims)[0].id;
  const turn = (over: Record<string, unknown> = {}) => ({
    slug: "gmail",
    messages: [{ role: "user", text: "I finished the first step" }],
    answers,
    ...over,
  });

  it("streams actions and a grounded answer, and tells the model what's done", async () => {
    calls.length = 0;
    handlers = {
      "copilot.0": () => [{ type: "tool_use", id: "toolu_m", name: "mark_done", input: { stepId: steps[1].id } }],
      "copilot.1": answer(`Marked it done [${claimId}].`),
    };
    const res = await post(chat, "/api/lab/copilot", turn({ done: [steps[0].id, "not-a-step"] }));
    expect(res.status).toBe(200);
    const ev = await events(res);
    expect(ev.find((e) => e.type === "action")).toMatchObject({ action: { kind: "mark_done", stepId: steps[1].id } });
    expect(ev.at(-1)).toMatchObject({ type: "answer", notCovered: false });
    expect(calls[0].system).toContain(`${steps[0].title} [DONE]`);
  });

  it("refuses more than 12 messages, an impossible combination of answers, and an unknown guide", async () => {
    const many = Array.from({ length: 13 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: "x" }));
    expect((await post(chat, "/api/lab/copilot", turn({ messages: many }))).status).toBe(400);
    expect(
      (
        await post(
          chat,
          "/api/lab/copilot",
          turn({ answers: { ...answers, account: ["personal"], audience: ["internal"] } }),
        )
      ).status,
    ).toBe(400);
    expect((await post(chat, "/api/lab/copilot", turn({ slug: "no-such-guide" }))).status).toBe(404);
  });

  it("researches a question without changing the guide", async () => {
    const base = (await loadGuide("gmail"))!.guide;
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
    const res = await post(research, "/api/lab/research", { slug: "gmail", question: "Is there a fee for review?" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { topic: string; claims: { text: string; check: string; sources: unknown[] }[] };
    expect(body.claims[0]).toMatchObject({ text: "Submitting an app for review is free.", check: "confirmed" });
    expect(body.claims[0].sources).toHaveLength(1);
    expect((await loadGuide("gmail"))!.guide.version).toBe(base.version);
  });
});
