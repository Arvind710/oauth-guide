import { getDeadline } from "@vercel/functions";
import { ulid } from "ulid";
import { assertBudget, ledgerEnabled, recordUsage } from "@/lib/ledger";
import type { RunEvent } from "@/lib/schema/events";
import { store, type Store } from "@/lib/store";
import { anthropicClient, type ModelClient } from "./anthropic";
import { costUsd, ESTIMATED_RUN_USD } from "./models";
import type { ProbeFetch } from "./probes";
import { DEFAULT_RUN_MS, runPipeline, STOP_BEFORE_DEADLINE_MS, type RunOutcome, type RunRequest } from "./pipeline";

/**
 * Starts a run with production dependencies: the Anthropic client, the
 * store, the local spend ledger (when running locally) and the function
 * deadline. Shared by the API route and the scripts.
 */
export function stopAtFromDeadline(startedAt = Date.now()): number {
  const deadline = getDeadline();
  return deadline ? deadline.getTime() - STOP_BEFORE_DEADLINE_MS : startedAt + DEFAULT_RUN_MS;
}

export interface StartOptions {
  model?: ModelClient;
  store?: Store;
  probeGet?: ProbeFetch;
  onEvent?: (e: RunEvent) => void;
  milestone?: string;
  purpose?: string;
  stopAt?: number;
}

export async function startRun(
  req: Omit<RunRequest, "runId"> & { runId?: string },
  o: StartOptions = {},
): Promise<{ runId: string; done: Promise<RunOutcome> }> {
  if (ledgerEnabled()) await assertBudget(ESTIMATED_RUN_USD);
  const runId = req.runId ?? ulid();
  const done = runPipeline(
    { ...req, runId },
    {
      model: o.model ?? anthropicClient(),
      store: o.store ?? store(),
      probeGet: o.probeGet,
      stopAt: o.stopAt ?? stopAtFromDeadline(),
      onEvent: o.onEvent,
      onUsage: ledgerEnabled()
        ? ({ stage, key, model, usage }) =>
            recordUsage({
              at: new Date().toISOString(),
              milestone: o.milestone ?? process.env.LEDGER_MILESTONE ?? "dev",
              purpose: o.purpose ?? `run ${runId} (${req.query})`,
              stage: key || stage,
              model,
              inputTokens: usage.input,
              outputTokens: usage.output,
              cacheReadTokens: usage.cacheRead,
              cacheWriteTokens: usage.cacheWrite,
              webSearches: usage.webSearches,
              costUsd: Number(costUsd(model, usage).toFixed(5)),
            })
        : undefined,
    },
  );
  return { runId, done };
}
