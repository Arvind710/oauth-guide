import { after } from "next/server";
import { ulid } from "ulid";
import { z } from "zod";
import { candidateSlug, inputsHash } from "@/lib/agent/pipeline";
import { startRun } from "@/lib/agent/run";
import { hasAnthropic } from "@/lib/env";
import { BudgetExceededError } from "@/lib/ledger";
import { clientIp, consumeDailyCap, hashIp, rateLimiter } from "@/lib/ratelimit";
import { AccountType, AudienceStage } from "@/lib/schema/guide";
import { replayStream, SSE_HEADERS } from "@/lib/sse";
import { store } from "@/lib/store";
import { keys, TTL } from "@/lib/store/keys";

/**
 * POST /api/runs: start a live run (architecture §7). Responds with the run's
 * SSE stream, or `{runId}` when the client asks for JSON. The pipeline runs
 * in `after()`, so a client that disconnects doesn't stop it.
 */
export const maxDuration = 300;

const Body = z.object({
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

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  const { query, inputs, regenerate } = parsed.data;
  const wantsJson = (request.headers.get("accept") ?? "").includes("application/json");
  const s = store();

  const respond = (runId: string) =>
    wantsJson
      ? json({ runId, url: `/runs/${runId}` }, 202)
      : new Response(replayStream(s, runId, 0, { signal: request.signal }), { headers: SSE_HEADERS });

  if (!hasAnthropic()) return json({ error: "Live generation is not configured on this deployment." }, 503);

  // An identical request already in flight: attach to it (EC-G02). No limit is consumed.
  const lockKey = keys.runLock(candidateSlug(query), inputsHash(inputs) || "default");
  const runId = ulid();
  if (!(await s.setIfAbsent(lockKey, runId, TTL.runLock))) {
    const existing = await s.get<string>(lockKey);
    if (existing && !regenerate) return respond(existing);
  }

  const ip = hashIp(clientIp(request.headers));
  const limited = await rateLimiter("gen", s).limit(ip);
  if (!limited.success) {
    await s.del(lockKey);
    return json(
      {
        error: "You've reached the hourly limit for new guides. Library and cached guides are still available.",
        reset: limited.reset,
      },
      429,
      { "Retry-After": String(Math.max(1, Math.ceil((limited.reset - Date.now()) / 1000))) },
    );
  }
  const cap = await consumeDailyCap(s);
  if (!cap.success) {
    await s.del(lockKey);
    return json(
      {
        error: "Today's generation capacity is used up. Library and cached guides are still available.",
        reset: cap.reset,
      },
      429,
    );
  }

  try {
    const { done } = await startRun({ runId, query, inputs, regenerate });
    after(done.catch(() => undefined).finally(() => s.del(lockKey)));
  } catch (e) {
    await s.del(lockKey);
    if (e instanceof BudgetExceededError) return json({ error: "The local spend budget is exhausted." }, 503);
    throw e;
  }
  return respond(runId);
}
