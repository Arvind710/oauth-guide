import { describe, expect, it } from "vitest";
import type { ModelCall, ModelClient, ModelResult } from "@/lib/agent/anthropic";
import type { LoopEvent } from "@/lib/copilot/loop";
import { runLabCopilot, type LabAction } from "@/lib/lab/copilot";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { defaultAnswers } from "@/lib/lab/path";
import { defaultInputs } from "@/lib/lab/templates";
import { message } from "../fixtures/messages";

const g = loadLabGuide("gmail")!;
const others = labSlugs().map((s) => loadLabGuide(s)!);
let n = 0;
const use = (name: string, input: unknown) => ({ type: "tool_use", id: `toolu_${++n}`, name, input });
function scripted(...turns: unknown[][]) {
  const calls: ModelCall[] = [];
  const model: ModelClient = {
    async call(c) {
      calls.push(structuredClone(c));
      const content = turns[Math.min(calls.length - 1, turns.length - 1)];
      const m = message(
        content,
        content.some((x) => (x as { type: string }).type === "tool_use") ? "tool_use" : "end_turn",
      );
      return {
        responses: [m],
        final: m,
        model: "claude-sonnet-5-5",
        usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, webSearches: 0 },
      } as ModelResult;
    },
  };
  return { model, calls };
}
async function collect(model: ModelClient, q: string, extra: object = {}) {
  const out: LoopEvent<LabAction>[] = [];
  for await (const e of runLabCopilot(g, [{ role: "user", text: q }], {
    model,
    choice: defaultAnswers(g),
    inputs: defaultInputs(g),
    others,
    ...extra,
  }))
    out.push(e);
  return out;
}

describe("screenshots", () => {
  it("go to the model as an image block before the text of the latest message", async () => {
    const claim = g.phases[0].steps[0].claims[0].id;
    const { model, calls } = scripted([
      use("answer", { text: `It says X [${claim}].`, notCovered: false, draft: null }),
    ]);
    await collect(model, "what is this?", { image: { mediaType: "image/png", data: "iVBORw0KGgo=" } });
    const content = calls[0].messages.at(-1)!.content as { type: string; source?: { data: string } }[];
    expect(content[0]).toMatchObject({
      type: "image",
      source: { type: "base64", media_type: "image/png", data: "iVBORw0KGgo=" },
    });
    expect(content[1]).toMatchObject({ type: "text", text: expect.stringContaining("screenshot attached (data too)") });
  });
  it("are absent without one: the message stays plain text", async () => {
    const claim = g.phases[0].steps[0].claims[0].id;
    const { model, calls } = scripted([use("answer", { text: `Yes [${claim}].`, notCovered: false, draft: null })]);
    await collect(model, "hi");
    expect(typeof calls[0].messages.at(-1)!.content).toBe("string");
  });
});

describe("other tested guides", () => {
  it("are named in the system prompt, with the same-provider note only where it holds", async () => {
    const { model, calls } = scripted([use("answer", { text: "x", notCovered: true, draft: null })]);
    await collect(model, "q");
    expect(calls[0].system).toMatch(/Other tested guides.*github: GitHub/);
    expect(calls[0].system).not.toMatch(/gmail: Gmail/);
  });
  it("can be searched, and their claims are citable with a link to that guide", async () => {
    const gh = loadLabGuide("github")!;
    const step = gh.phases.flatMap((p) => p.steps).find((s) => /register/i.test(s.title))!;
    const id = `github.${step.claims[0].id}`;
    const { model } = scripted(
      [use("other_guide", { query: step.title, slug: "github" })],
      [use("answer", { text: `On GitHub it's a short form [${id}].`, notCovered: false, draft: null })],
    );
    const out = await collect(model, "how does GitHub compare?");
    const a = out.find((e) => e.type === "answer");
    expect(a).toMatchObject({
      notCovered: false,
      citations: [{ id, href: `/guides/github#claim-${step.claims[0].id}` }],
    });
  });
  it("can't be cited without being looked up first", async () => {
    const gh = loadLabGuide("github")!;
    const id = `github.${gh.phases[0].steps[0].claims[0].id}`;
    const { model } = scripted([use("answer", { text: `Yes [${id}].`, notCovered: false, draft: null })]);
    const out = await collect(model, "q");
    expect(out.find((e) => e.type === "answer")).toMatchObject({ notCovered: true });
  });
});

describe("several actions in one turn", () => {
  it("each tool sees the answers an earlier tool changed", async () => {
    const claim = g.phases[0].steps[0].claims[0].id;
    const { model } = scripted(
      [use("set_answer", { questionId: "account", values: ["workspace"] })],
      [use("set_answer", { questionId: "audience", values: ["internal"] })],
      [use("answer", { text: `Done [${claim}].`, notCovered: false, draft: null })],
    );
    const out = await collect(model, "Only people in my Workspace will use it.");
    const acts = out.flatMap((e) => (e.type === "action" ? [e.action] : []));
    expect(acts).toEqual([
      { kind: "set_answer", questionId: "account", values: ["workspace"] },
      { kind: "set_answer", questionId: "audience", values: ["internal"] },
    ]);
  });
});
