import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { costUsd } from "@/lib/agent/models";
import { assertBudget, BudgetExceededError, recordUsage, spentUsd } from "@/lib/ledger";

const entry = (costUsd: number) => ({
  at: "2026-12-05T00:00:00Z", milestone: "M3", purpose: "test", stage: "research", model: "claude-sonnet-5-5",
  inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0, costUsd,
}); // prettier-ignore

describe("ledger", () => {
  it("sums recorded spend and refuses work over budget", async () => {
    const file = path.join(await mkdtemp(path.join(tmpdir(), "ledger-")), "usage.jsonl");
    await recordUsage(entry(10), file);
    await recordUsage(entry(14.7), file);
    expect(await spentUsd(file)).toBeCloseTo(24.7);
    await expect(assertBudget(0.2, { file, budgetUsd: 25 })).resolves.toMatchObject({ remaining: expect.closeTo(0.3) });
    await expect(assertBudget(0.6, { file, budgetUsd: 25 })).rejects.toBeInstanceOf(BudgetExceededError);
    await expect(assertBudget(0.6, { file, budgetUsd: 25, allowOverBudget: true })).resolves.toBeTruthy();
  });

  it("prices tokens and searches", () => {
    const u = { input: 1_000_000, output: 100_000, cacheRead: 0, cacheWrite: 0, webSearches: 5 };
    expect(costUsd("claude-sonnet-5-5", u)).toBeCloseTo(2 + 1 + 0.05);
    expect(costUsd("claude-opus-5-5", u)).toBeCloseTo(4 + 2 + 0.05);
  });
});
