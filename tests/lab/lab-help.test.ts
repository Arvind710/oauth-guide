import { MemoryStore } from "@/lib/store/memory";
import { describe, expect, it } from "vitest";
import type { ModelCall, ModelClient, ModelResult } from "@/lib/agent/anthropic";
import type { LoopEvent } from "@/lib/copilot/loop";
import { collectLabClaims, labContext, LAB_NOT_COVERED, runLabCopilot, type LabAction } from "@/lib/lab/copilot";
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
