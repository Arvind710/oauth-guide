import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Spheres } from "@/components/run/run-view";
import { runCall, type Send } from "@/lib/agent/anthropic";
import { runPipeline } from "@/lib/agent/pipeline";
import { stepOf } from "@/lib/agent/steps-feed";
import type { RunEvent } from "@/lib/schema/events";
import { MemoryStore } from "@/lib/store/memory";
import { replayer, type Recording } from "../../scripts/lib-recording";

describe("live feed (plan 2)", () => {
  it("turns searches and page reads into feed lines; ignores model text and other tools", () => {
    expect(
      stepOf({ type: "server_tool_use", id: "1", name: "web_search", input: { query: "asana oauth" } } as never),
    ).toEqual({
      kind: "search",
      text: "the web for “asana oauth”",
    });
    expect(
      stepOf({
        type: "server_tool_use",
        id: "2",
        name: "web_fetch",
        input: { url: "https://www.asana.com/docs/oauth" },
      } as never),
    ).toEqual({ kind: "read", text: "asana.com/docs/oauth", url: "https://www.asana.com/docs/oauth" });
    expect(stepOf({ type: "text", text: "secret plan" } as never)).toBeNull();
    expect(
      stepOf({ type: "server_tool_use", id: "3", name: "web_fetch", input: { url: "javascript:alert(1)" } } as never),
    ).toBeNull();
  });

  it("runCall hands the stream's blocks to onBlock", async () => {
    const seen: string[] = [];
    const send: Send = async (_p, onBlock) => {
      onBlock?.({ type: "text", text: "x" } as never);
      return { content: [], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } } as never;
    };
    await runCall(send, { key: "k", stage: "resolve", system: "s", messages: [], onBlock: (b) => seen.push(b.type) });
    expect(seen).toEqual(["text"]);
  });

  it("a replayed run streams its searches and reads as step events, in the research stage", async () => {
    const dir = path.join(__dirname, "..", "fixtures", "runs");
    const f = readdirSync(dir).find((x) => x.startsWith("github"))!;
    const fx = JSON.parse(readFileSync(path.join(dir, f), "utf8")) as Recording & { query: string };
    const { model, probe } = replayer(fx);
    const events: RunEvent[] = [];
    await runPipeline(
      { runId: "01JREPLAY00000000000000000", query: fx.query, inputs: {}, regenerate: true },
      { model, probeGet: probe, store: new MemoryStore(), onEvent: (e) => events.push(e) },
    );
    const steps = events.filter((e): e is Extract<RunEvent, { type: "step" }> => e.type === "step");
    expect(steps.filter((s) => s.kind === "search").length).toBeGreaterThan(2);
    expect(steps.filter((s) => s.kind === "read").length).toBeGreaterThan(2);
    expect(steps.every((s) => s.at)).toBe(true);
    // The run page times a finished run to the save, not to the last progress line (HubSpot showed 2 min 41 s).
    const done = events.at(-1);
    const lastActivity = events.filter((e) => e.type === "activity").at(-1);
    expect(done?.type).toBe("run.done");
    if (done?.type !== "run.done" || lastActivity?.type !== "activity") throw new Error("events");
    expect(Date.parse(done.at!)).toBeGreaterThanOrEqual(Date.parse(lastActivity.at!));
  });

  it("the working spheres are three, and hidden from screen readers", () => {
    const html = renderToStaticMarkup(<Spheres />);
    expect(html.match(/<i>/g)).toHaveLength(3);
    expect(html).toContain('aria-hidden="true"');
  });
});
