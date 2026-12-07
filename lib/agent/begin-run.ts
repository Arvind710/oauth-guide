import { after } from "next/server";
import { ulid } from "ulid";
import { z } from "zod";
import { candidateSlug, freshGuide, guideSlug, inputsHash } from "@/lib/agent/pipeline";
import { startRun } from "@/lib/agent/run";
import { hasAnthropic } from "@/lib/env";
import { isWithdrawn, WITHDRAWN_MESSAGE } from "@/lib/withdrawn";
import { BudgetExceededError } from "@/lib/ledger";
import { clientIp, consumeDailyCap, hashIp, rateLimiter } from "@/lib/ratelimit";
import { AccountType, AudienceStage } from "@/lib/schema/guide";
import type { Store } from "@/lib/store";
import { keys, TTL } from "@/lib/store/keys";

/** A live-run request, as `/api/runs` and the MCP `generate_guide` tool accept it. */
export const RunRequestBody = z.object({
  query: z
    .string()
    .trim()
    .min(1, "Enter an app name or URL.")
    .max(200, "Use at most 200 characters.")
    .refine((q) => !/[\u0000-\u001f\u007f]/.test(q), "Remove control characters."),
  inputs: z
    .object({
      audience: AudienceStage.optional(),
      useCase: z.string().trim().max(300).optional(),
      accountType: AccountType.optional(),
      dataOnServers: z.boolean().optional(),
    })
    .default({}),
  regenerate: z.boolean().optional(),
});
export type RunRequestBody = z.infer<typeof RunRequestBody>;

export type BeginRunResult =
  | { ok: true; runId: string; attached: boolean }
  | { ok: false; status: 409 | 429 | 503; error: string; retryAfterS?: number };

/**
 * Start a live run under the generation limits (A10, architecture §7), shared
 * by `/api/runs` and MCP `generate_guide`. An identical request already in
 * flight is attached to without consuming a limit (EC-G02). The pipeline runs
 * in `after()`, so a client that disconnects doesn't stop it.
 */
export async function beginRun(body: RunRequestBody, headers: Headers, s: Store): Promise<BeginRunResult> {
  const { query, inputs, regenerate } = body;
  if (!hasAnthropic())
    return { ok: false, status: 503, error: "Live generation is not configured on this deployment." };

  if (isWithdrawn(candidateSlug(query)) && !regenerate) return { ok: false, status: 409, error: WITHDRAWN_MESSAGE };

  const lockKey = keys.runLock(candidateSlug(query), inputsHash(inputs) || "default");
  const runId = ulid();
  if (!(await s.setIfAbsent(lockKey, runId, TTL.runLock))) {
    const existing = await s.get<string>(lockKey);
    if (existing && !regenerate) return { ok: true, runId: existing, attached: true };
  }

  // A guide made for the same app in the last 7 days opens at once and costs nothing: it doesn't
  // count against the hourly or daily limits (the pipeline's first step finds it the same way).
  const cached =
    !regenerate && !!(await freshGuide(s, guideSlug(candidateSlug(query), inputs), new Date()).catch(() => null));
  if (cached) {
    await startRun({ runId, query, inputs }).then(
      ({ done }) => after(() => done.catch(() => undefined).finally(() => s.del(lockKey))),
      async (e) => {
        await s.del(lockKey);
        throw e;
      },
    );
    return { ok: true, runId, attached: false };
  }

  const limited = await rateLimiter("gen", s).limit(hashIp(clientIp(headers)));
  if (!limited.success) {
    await s.del(lockKey);
    return {
      ok: false,
      status: 429,
      error: "You've reached the hourly limit for new guides. Library and cached guides are still available.",
      retryAfterS: Math.max(1, Math.ceil((limited.reset - Date.now()) / 1000)),
    };
  }
  const cap = await consumeDailyCap(s);
  if (!cap.success) {
    await s.del(lockKey);
    return {
      ok: false,
      status: 429,
      error: "Today's generation capacity is used up. Library and cached guides are still available.",
    };
  }

  try {
    const { done } = await startRun({ runId, query, inputs, regenerate });
    // A callback, not the promise itself (A41): Next carries out cache clears
    // (revalidateTag on save) requested while an after() callback runs; for a
    // promise it only waits, and the guide's page would stay stale.
    after(() => done.catch(() => undefined).finally(() => s.del(lockKey)));
  } catch (e) {
    await s.del(lockKey);
    if (e instanceof BudgetExceededError)
      return { ok: false, status: 503, error: "The local spend budget is exhausted." };
    throw e;
  }
  return { ok: true, runId, attached: false };
}
