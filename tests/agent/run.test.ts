import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startRun, type RunSummary } from "@/lib/agent/run";
import { MemoryStore } from "@/lib/store/memory";
import { replayer, type Recording } from "../../scripts/lib-recording";

const fx = JSON.parse(
  readFileSync(path.join(__dirname, "..", "fixtures", "runs", "github.json"), "utf8"),
) as Recording & { query: string };

describe("startRun summary log", () => {
  it("logs one run.summary line with cost, tokens and timings", async () => {
    const lines: string[] = [];
    const { model, probe } = replayer(fx);
    const { done } = await startRun(
      { query: fx.query, inputs: {}, regenerate: true },
      { model, probeGet: probe, store: new MemoryStore(), log: (l) => lines.push(l), stopAt: Date.now() + 60_000 },
    );
    await done;
    await new Promise((r) => setImmediate(r));
    expect(lines).toHaveLength(1);
    const s = JSON.parse(lines[0]) as RunSummary;
    expect(s.event).toBe("run.summary");
    expect(s.outcome).toBe("done");
    expect(s.slug).toBe("github");
    expect(s.calls).toBeGreaterThan(3);
    expect(s.costUsd).toBeGreaterThan(0.1);
    expect(s.tokens.output).toBeGreaterThan(0);
    expect(Object.keys(s.stageTimingsMs).length).toBeGreaterThan(0);
    expect(lines[0]).not.toMatch(/sk-ant|api[_-]?key/i);
  });

  it("logs an error summary when the pipeline throws", async () => {
    const lines: string[] = [];
    const failing = { call: async () => Promise.reject(new Error("boom")) };
    const { done } = await startRun(
      { query: "Example", inputs: {}, regenerate: true },
      { model: failing, store: new MemoryStore(), log: (l) => lines.push(l), stopAt: Date.now() + 60_000 },
    );
    await done.catch(() => undefined);
    await new Promise((r) => setImmediate(r));
    const s = JSON.parse(lines[0]) as RunSummary;
    expect(["error", "no-guide"]).toContain(s.outcome);
    expect(s.costUsd).toBe(0);
  });
});
