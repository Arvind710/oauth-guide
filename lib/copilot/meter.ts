import { ledgerEnabled, recordUsage } from "@/lib/ledger";
import type { ModelClient } from "@/lib/agent/anthropic";
import { addUsage, costUsd, emptyUsage, type ModelId, type Usage } from "@/lib/agent/models";

/**
 * Meters a copilot request's model calls: the local spend ledger when
 * running locally, and one JSON summary line per request for Vercel logs
 * (same shape idea as `run.summary`). Never logs chat text.
 */
export function meter(event: "copilot.summary" | "followup.summary", purpose: string) {
  const started = Date.now();
  let total: Usage = emptyUsage();
  let cost = 0;
  let calls = 0;
  const pending: Promise<void>[] = [];
  return {
    onUsage({ model, usage, key }: { model: ModelId; usage: Usage; key?: string }) {
      const c = costUsd(model, usage);
      cost += c;
      calls += 1;
      total = addUsage(total, usage);
      if (ledgerEnabled())
        pending.push(
          recordUsage({
            at: new Date().toISOString(),
            milestone: process.env.LEDGER_MILESTONE ?? "dev",
            purpose,
            stage: key ?? event,
            model,
            inputTokens: usage.input,
            outputTokens: usage.output,
            cacheReadTokens: usage.cacheRead,
            cacheWriteTokens: usage.cacheWrite,
            webSearches: usage.webSearches,
            costUsd: Number(c.toFixed(5)),
          }).catch(() => undefined),
        );
    },
    async done(outcome: string, extra: Record<string, unknown> = {}, log = (l: string) => console.info(l)) {
      await Promise.all(pending);
      log(
        JSON.stringify({
          event,
          outcome,
          durationMs: Date.now() - started,
          costUsd: Number(cost.toFixed(4)),
          calls,
          tokens: total,
          ...extra,
        }),
      );
    },
  };
}

/** A client that reports every call's usage (including calls made inside reused pipeline stages). */
export function metered(
  client: ModelClient,
  onUsage: (u: { model: ModelId; usage: Usage; key?: string }) => void,
): ModelClient {
  return {
    async call(c) {
      const r = await client.call(c);
      onUsage({ model: r.model, usage: r.usage, key: c.key });
      return r;
    },
  };
}
