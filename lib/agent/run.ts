import { getDeadline } from "@vercel/functions";
import { ulid } from "ulid";
import { assertBudget, ledgerEnabled, recordUsage } from "@/lib/ledger";
import type { RunEvent } from "@/lib/schema/events";
import { store, type Store } from "@/lib/store";
import { devReplay } from "./dev-replay";
import { anthropicClient, type ModelClient } from "./anthropic";
import { addUsage, costUsd, emptyUsage, ESTIMATED_RUN_USD, type Usage } from "./models";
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
  /** Where the one-line run summary goes; defaults to console.info (Vercel logs). */
  log?: (line: string) => void;
}

/** One-line JSON summary per run, so deployed spend and latency are visible in `vercel logs`. */
export interface RunSummary {
  event: "run.summary";
  runId: string;
  query: string;
  outcome: "done" | "partial" | "no-guide" | "error";
  slug?: string;
  version?: string;
  durationMs: number;
  costUsd: number;
  calls: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
  webSearches: number;
  stageTimingsMs: Record<string, number>;
  error?: string;
}

export function runSummary(
  base: Pick<RunSummary, "runId" | "query" | "durationMs" | "costUsd" | "calls">,
  usage: Usage,
  outcome: RunSummary["outcome"],
  extra: Partial<RunSummary> = {},
): RunSummary {
  return {
    event: "run.summary",
    ...base,
    costUsd: Number(base.costUsd.toFixed(4)),
    outcome,
    tokens: { input: usage.input, output: usage.output, cacheRead: usage.cacheRead, cacheWrite: usage.cacheWrite },
    webSearches: usage.webSearches,
    stageTimingsMs: {},
    ...extra,
  };
}

export async function startRun(
  req: Omit<RunRequest, "runId"> & { runId?: string },
  o: StartOptions = {},
): Promise<{ runId: string; done: Promise<RunOutcome> }> {
  if (ledgerEnabled()) await assertBudget(ESTIMATED_RUN_USD);
  const runId = req.runId ?? ulid();
  const startedAt = Date.now();
  const log = o.log ?? ((line: string) => console.info(line));
  let spent = 0;
  let calls = 0;
  let total = emptyUsage();
  const replay = o.model ? undefined : devReplay();
  const done = runPipeline(
    { ...req, runId },
    {
      model: o.model ?? replay?.model ?? anthropicClient(),
      store: o.store ?? store(),
      probeGet: o.probeGet ?? replay?.probeGet,
      stopAt: o.stopAt ?? stopAtFromDeadline(),
      onEvent: o.onEvent,
      onUsage: async ({ stage, key, model, usage }) => {
        const cost = costUsd(model, usage);
        spent += cost;
        calls += 1;
        total = addUsage(total, usage);
        // A replay (AGENT_REPLAY) costs nothing: its recorded usage is not spend.
        if (!ledgerEnabled() || replay) return;
        await recordUsage({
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
          costUsd: Number(cost.toFixed(5)),
        });
      },
    },
  );
  const base = () => ({ runId, query: req.query, durationMs: Date.now() - startedAt, costUsd: spent, calls });
  done.then(
    (out) => {
      const outcome = !out.guide ? "no-guide" : out.guide.meta.partial ? "partial" : "done";
      log(
        JSON.stringify(
          runSummary(base(), total, outcome, {
            slug: out.guide?.slug,
            version: out.guide?.version,
            stageTimingsMs: out.timingsMs,
          }),
        ),
      );
    },
    (e: unknown) => {
      log(
        JSON.stringify(
          runSummary(base(), total, "error", { error: e instanceof Error ? e.message.slice(0, 200) : "unknown" }),
        ),
      );
    },
  );
  return { runId, done };
}
