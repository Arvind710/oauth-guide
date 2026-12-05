import { describe, expect, it } from "vitest";
import { z } from "zod";
import { extractJson, ModelStopError, parseStructured, runCall, seenUrls, type Send } from "@/lib/agent/anthropic";
import { fetchResult, message, searchResult, text } from "../fixtures/messages";

const call = {
  key: "t",
  stage: "research" as const,
  system: "sys",
  messages: [{ role: "user" as const, content: "hi" }],
};

describe("runCall", () => {
  it("sends the contract settings: fallback beta, effort, cached system prompt", async () => {
    let params: Parameters<Send>[0] | undefined;
    await runCall(async (p) => ((params = p), message([text("ok")])), call);
    expect(params).toMatchObject({
      model: "claude-sonnet-5-5",
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: [{ type: "text", text: "sys", cache_control: { type: "ephemeral" } }],
    });
  });

  it("resends paused turns unchanged and keeps every response", async () => {
    const sent: number[] = [];
    const replies = [
      message([searchResult([{ url: "https://a.example/1", title: "A" }])], "pause_turn"),
      message([text("done")]),
    ];
    const result = await runCall(async (p) => (sent.push(p.messages.length), replies.shift()!), call);
    expect(sent).toEqual([1, 2]); // the paused assistant turn was appended, no extra user message
    expect(result.responses).toHaveLength(2);
    expect(seenUrls(result.responses)).toEqual([{ url: "https://a.example/1", title: "A" }]);
    expect(result.usage.input).toBe(2000);
  });

  it("gives up after three continuations", async () => {
    await expect(runCall(async () => message([], "pause_turn"), call)).rejects.toMatchObject({ code: "paused" });
  });

  it("raises a refusal before reading content", async () => {
    const refused = message([text("partial")], "refusal", {
      stop_details: { type: "refusal", category: "cyber", explanation: null },
    } as never);
    await expect(runCall(async () => refused, call)).rejects.toBeInstanceOf(ModelStopError);
    await expect(runCall(async () => refused, call)).rejects.toMatchObject({ code: "refusal" });
  });

  it("treats a cut-off answer as an error", async () => {
    await expect(runCall(async () => message([text("{")], "max_tokens"), call)).rejects.toMatchObject({
      code: "max_tokens",
    });
  });
});

describe("output parsing", () => {
  it("validates structured output", () => {
    const schema = z.object({ a: z.number() });
    expect(parseStructured(schema, message([text('{"a":1}')]))).toEqual({ a: 1 });
    expect(() => parseStructured(schema, message([text('{"a":"x"}')]))).toThrow(ModelStopError);
    expect(() => parseStructured(schema, message([text("nope")]))).toThrow(/not valid JSON/);
  });

  it("extracts the last JSON fence from free text", () => {
    expect(extractJson('Notes\n```json\n{"x":1}\n```\nthen\n```json\n{"x":2}\n```')).toEqual({ x: 2 });
    expect(extractJson('Answer: {"y":3} done')).toEqual({ y: 3 });
    expect(extractJson("no json")).toBeUndefined();
  });

  it("collects fetched URLs as seen", () => {
    expect(seenUrls([message([fetchResult("https://docs.example/oauth", "OAuth")])])).toEqual([
      { url: "https://docs.example/oauth", title: "OAuth" },
    ]);
  });
});
