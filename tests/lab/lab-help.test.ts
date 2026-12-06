import { MemoryStore } from "@/lib/store/memory";
import { describe, expect, it } from "vitest";
import type { ModelCall, ModelClient, ModelResult } from "@/lib/agent/anthropic";
import type { LoopEvent } from "@/lib/copilot/loop";
import {
  collectLabClaims,
  labContext,
  LAB_NOT_COVERED,
  runLabCopilot,
  runLabTool,
  type LabAction,
} from "@/lib/lab/copilot";
import { chatHistory } from "@/lib/lab/chat";
import { claudeCodeCommand, mcpAsk, shellQuote } from "@/lib/lab/handoff";
import { matchPitfall } from "@/lib/lab/help";
import { loadLabGuide } from "@/lib/lab/load";
import { renderLabMarkdown } from "@/lib/lab/markdown";
import { currentStep, defaultAnswers, stepsFor, type Answers } from "@/lib/lab/path";
import { defaultInputs } from "@/lib/lab/templates";
import { getSetupTasksTool } from "@/lib/mcp/tools";
import { message } from "../fixtures/messages";

const g = loadLabGuide("gmail")!;
const choice: Answers = defaultAnswers(g);
const DEFAULT_INPUTS = defaultInputs(g);
const steps = stepsFor(g, choice).flatMap((p) => p.steps);

describe("step focus", () => {
  it("is the first step not done, and none when all are done", () => {
    expect(currentStep(steps, [])).toBe(steps[0].id);
    expect(currentStep(steps, [steps[0].id, steps[2].id])).toBe(steps[1].id);
    expect(
      currentStep(
        steps,
        steps.map((s) => s.id),
      ),
    ).toBeUndefined();
  });
});

describe("free help: matching what the developer sees to known pitfalls", () => {
  it("finds redirect_uri_mismatch exactly, where it shows and where it's caused", () => {
    const hits = matchPitfall("Error 400: redirect_uri_mismatch", g, choice);
    expect(
      hits
        .slice(0, 2)
        .map((h) => h.stepId)
        .sort(),
    ).toEqual(["client", "consent"]);
    expect(hits[0].exact).toBe(true);
  });

  it("ranks the step you are on first", () => {
    expect(matchPitfall("Error 400: redirect_uri_mismatch", g, choice, "consent")[0]).toMatchObject({
      stepId: "consent",
      fix: expect.stringMatching(/error details/),
    });
    expect(matchPitfall("Error 400: redirect_uri_mismatch", g, choice, "client")[0].stepId).toBe("client");
  });

  it("finds the test-user Save quirk from the console's wording", () => {
    const [hit] = matchPitfall("Ineligible accounts not added", g, choice);
    expect(hit.stepId).toBe("test-users");
  });

  it("finds access_denied for a user who is not a tester", () => {
    const hits = matchPitfall("Error 403: access_denied", g, choice);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].error ?? hits[0].what).toMatch(/access_denied/);
  });

  it("returns nothing for text the guide doesn't know", () => {
    expect(matchPitfall("my cat walked on the keyboard", g, choice)).toEqual([]);
  });

  it("numbers hits as on the page", () => {
    const [hit] = matchPitfall("Error 400: redirect_uri_mismatch", g, choice);
    expect(steps[hit.n - 1].id).toBe(hit.stepId);
  });
});

describe("lab copilot", () => {
  const claims = collectLabClaims(g);
  const claimId = claims[0].id;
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
  async function collect(model: ModelClient, q: string, stepId?: string) {
    const out: LoopEvent<LabAction>[] = [];
    for await (const e of runLabCopilot(g, [{ role: "user", text: q }], {
      model,
      choice,
      inputs: DEFAULT_INPUTS,
      ...(stepId ? { stepId } : {}),
    }))
      out.push(e);
    return out;
  }

  it("sees the path, the steps with their pitfalls and errors, and the claims", () => {
    const ctx = labContext(g, choice, DEFAULT_INPUTS);
    expect(ctx).toContain("{step:consent}");
    expect(ctx).toContain('Error: "Error 400: redirect_uri_mismatch"');
    expect(ctx).toContain(`{${claimId}}`);
    expect(ctx).toContain("Acme Agent");
    expect(ctx).not.toMatch(/composio/i);
  });

  it("answers with citations from this guide, and tells the model the current step", async () => {
    const { model, calls } = scripted([use("answer", { text: `Yes [${claimId}].`, notCovered: false, draft: null })]);
    const [a] = await collect(model, "Is this right?", "consent");
    expect(a).toMatchObject({ type: "answer", notCovered: false, citations: [{ id: claimId }] });
    expect(JSON.stringify(calls[0].messages)).toMatch(/is on step \d+ \{step:consent\}/);
  });

  it("rejects an invented claim ID, without a research offer", async () => {
    const { model } = scripted([use("answer", { text: "Yes [made-up-id].", notCovered: false, draft: null })]);
    const [a] = await collect(model, "Is this right?");
    expect(a).toMatchObject({ type: "answer", notCovered: true, text: LAB_NOT_COVERED });
    expect(a).not.toHaveProperty("offerResearch");
  });

  it("can open a step on the page and match an error", async () => {
    const { model } = scripted(
      [use("find_error", { text: "redirect_uri_mismatch" }), use("go_to_step", { stepId: "consent" })],
      [use("answer", { text: "Opened it.", notCovered: false, draft: null })],
    );
    const events = await collect(model, "I get redirect_uri_mismatch");
    const actions = events.filter((e) => e.type === "action").map((e) => (e as { action: LabAction }).action.kind);
    expect(actions).toEqual(["pitfalls", "go_to_step"]);
    expect(events.at(-1)).toMatchObject({ type: "answer", notCovered: false });
  });

  it("after an action, uncited text is dropped; cited text stays", async () => {
    const uncited = scripted(
      [use("mark_done", { stepId: steps[0].id })],
      [use("answer", { text: "Done. Verification takes 3 days.", notCovered: false, draft: null })],
    );
    expect((await collect(uncited.model, "I did step 1")).at(-1)).toMatchObject({ type: "answer", text: "" });
    const cited = scripted(
      [use("mark_done", { stepId: steps[0].id })],
      [use("answer", { text: `Done. Next is consent [${claimId}].`, notCovered: false, draft: null })],
    );
    expect((await collect(cited.model, "I did step 1")).at(-1)).toMatchObject({
      text: `Done. Next is consent [${claimId}].`,
    });
  });

  it("won't open a step that isn't on the developer's path", async () => {
    const testers: Answers = { ...choice, audience: ["testing"] };
    const offPath = stepsFor(g, choice)
      .flatMap((p) => p.steps)
      .find(
        (s) =>
          !stepsFor(g, testers)
            .flatMap((p) => p.steps)
            .some((t) => t.id === s.id),
      )!;
    const { model } = scripted(
      [use("go_to_step", { stepId: offPath.id })],
      [use("answer", { text: "x", notCovered: true, draft: null })],
    );
    const events: LoopEvent<LabAction>[] = [];
    for await (const e of runLabCopilot(g, [{ role: "user", text: "q" }], {
      model,
      choice: testers,
      inputs: DEFAULT_INPUTS,
    }))
      events.push(e);
    expect(events.some((e) => e.type === "action")).toBe(false);
  });
});

describe("lab copilot: acting on the page (checked before the page applies it)", () => {
  const deps = { choice: { ...choice, account: ["personal"] }, inputs: DEFAULT_INPUTS, done: [steps[0].id] };
  const run = (name: string, input: unknown) => runLabTool(name, input, g, deps);

  it("marks a step on the path done, but not one already done or off the path", async () => {
    expect((await run("mark_done", { stepId: steps[1].id })).action).toEqual({
      kind: "mark_done",
      stepId: steps[1].id,
    });
    expect((await run("mark_done", { stepId: steps[0].id })).action).toBeUndefined();
    expect((await run("mark_done", { stepId: "no-such-step" })).action).toBeUndefined();
  });

  it("changes an answer only to a possible combination", async () => {
    expect((await run("set_answer", { questionId: "audience", values: ["testing"] })).action).toMatchObject({
      kind: "set_answer",
      values: ["testing"],
    });
    const impossible = await run("set_answer", { questionId: "audience", values: ["internal"] });
    expect(impossible.action).toBeUndefined();
    expect(impossible.result).toMatch(/Workspace/);
    expect((await run("set_answer", { questionId: "audience", values: ["testing", "public"] })).action).toBeUndefined();
    expect((await run("set_answer", { questionId: "audience", values: ["everyone"] })).action).toBeUndefined();
  });

  it("fills in a known detail; a redirect URI must be a URL", async () => {
    expect((await run("set_field", { fieldId: "appName", value: "Inbox Pilot" })).action).toEqual({
      kind: "set_field",
      fieldId: "appName",
      value: "Inbox Pilot",
    });
    expect((await run("set_field", { fieldId: "redirectUri", value: "localhost callback" })).action).toBeUndefined();
    expect((await run("set_field", { fieldId: "password", value: "x" })).action).toBeUndefined();
  });

  it("shows the code and an agent hand-off in the panel", async () => {
    const code = await run("show_code", { lang: "python" });
    expect(code.action).toMatchObject({ kind: "draft" });
    expect((code.action as { text: string }).text).toContain("urllib");
    const agentStep = steps.find((s) => s.agentTask)!;
    expect((await run("hand_off", { stepId: agentStep.id })).action).toMatchObject({ kind: "draft" });
    expect((await run("hand_off", { stepId: steps.find((s) => !s.agentTask)!.id })).action).toBeUndefined();
  });

  it("knows what's done and what's left", () => {
    const ctx = labContext(g, choice, DEFAULT_INPUTS, [steps[0].id]);
    expect(ctx).toContain(`{step:${steps[0].id}} ${steps[0].title} [DONE]`);
    expect(ctx).toMatch(/Progress: 1 steps done, \d+ left/);
  });
});

describe("chat history for the copilot", () => {
  it("includes matched problems, starts and ends with the developer, and doesn't repeat the question", () => {
    const h = chatHistory(
      [
        { kind: "note", text: "Opened step 2" },
        { kind: "user", text: "I see redirect_uri_mismatch" },
        { kind: "hits", hits: [{ n: 4, what: "Redirect URI mismatch", fix: "Add the URI" }] },
      ],
      "(Not it.)",
    );
    expect(h).toEqual([{ role: "user", text: "I see redirect_uri_mismatch\n(Not it.)" }]);
    const longer = chatHistory([
      { kind: "answer", text: "earlier" },
      { kind: "user", text: "a" },
      { kind: "did", text: "Marked step 1 done." },
      { kind: "user", text: "b" },
    ]);
    expect(longer.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
  });
});

describe("Markdown and the agent runbook", () => {
  it("renders the page for the reader's details, without Composio", () => {
    const md = renderLabMarkdown(g, choice, { ...DEFAULT_INPUTS, appName: "Inbox Pilot" });
    expect(md).toContain("Inbox Pilot");
    expect(md).toContain("redirect_uri_mismatch");
    expect(md).not.toMatch(/composio|\{\{/i);
  });

  it("the runbook gives the agent its tasks and marks every stop point", () => {
    const md = renderLabMarkdown(g, choice, DEFAULT_INPUTS, { runbook: true });
    expect(md).toContain("Rules for the agent");
    expect(md).toContain("STOP: hand back to the developer");
    expect(md).toContain("```text");
    expect(md).not.toContain("Evidence:");
  });
});

describe("hand-off helpers", () => {
  it("shell-quotes tasks safely for Claude Code", () => {
    expect(shellQuote("it's")).toBe(`'it'\\''s'`);
    expect(claudeCodeCommand('say "hi"; rm -rf /')).toBe(`claude 'say "hi"; rm -rf /'`);
  });
  it("tells an MCP-connected agent which tool and step to use", () => {
    expect(mcpAsk("gmail", "client")).toContain('get_setup_tasks for "gmail" and do step "client"');
  });
});

describe("MCP get_setup_tasks", () => {
  const call = async (args: Record<string, unknown>) =>
    JSON.parse(
      (
        await getSetupTasksTool({ slug: "gmail", ...args } as never, {
          base: "https://x",
        })
      ).content[0].text,
    );

  it("returns the path's steps in order, filled, with stop points", async () => {
    const out = await call({ details: { appName: "Inbox Pilot" } });
    expect(out.steps.map((s: { id: string }) => s.id)).toEqual(steps.map((s) => s.id));
    expect(out.steps.find((s: { owner: string }) => s.owner === "you-only").stop).toBe(true);
    expect(out.steps.find((s: { owner: string }) => s.owner === "your-agent").stop).toBe(false);
    expect(JSON.stringify(out)).toContain("Inbox Pilot");
    expect(JSON.stringify(out)).not.toContain("{{");
  });

  it("filters to one step, and to a smaller path for testers", async () => {
    expect((await call({ stepId: "client" })).steps).toHaveLength(1);
    expect((await call({ answers: { audience: ["testing"] } })).steps.length).toBeLessThan(steps.length);
    const out = await call({});
    expect(out.questions.map((q: { id: string }) => q.id)).toEqual(["account", "audience", "scopes"]);
    expect(out.details.find((d: { id: string }) => d.id === "redirectUri")).toBeTruthy();
  });

  it("refuses an impossible path and an unknown guide", async () => {
    expect(
      (
        await getSetupTasksTool(
          { slug: "gmail", answers: { account: ["personal"], audience: ["internal"] } } as never,
          {
            base: "",
          },
        )
      ).isError,
    ).toBe(true);
    expect((await getSetupTasksTool({ slug: "nope" } as never, { base: "", store: new MemoryStore() })).isError).toBe(
      true,
    );
  });
});

describe("key figures", () => {
  it("round the first connection, spell out the wait, and follow the answers", async () => {
    const { keyFigures, aboutMinutes, fmtDaysLong } = await import("@/lib/lab/path");
    expect(aboutMinutes([30, 72])).toBe("About 1 hour");
    expect(aboutMinutes([10, 20])).toBe("About 15 min");
    expect(fmtDaysLong([35, 98])).toBe("5–14 weeks");
    expect(fmtDaysLong([3, 10])).toBe("3–10 days");
    const pub = keyFigures(g, choice);
    expect(pub[1].note).toContain("waiting on Google");
    const testers = keyFigures(g, { ...choice, audience: ["testing"] });
    expect(testers[1].value).toBe("No review");
  });
});
