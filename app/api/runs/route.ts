import { beginRun, RunRequestBody } from "@/lib/agent/begin-run";
import { knownGuideFor } from "@/lib/agent/known-guide";
import { candidateSlug, freshGuide, guideSlug } from "@/lib/agent/pipeline";
import { replayStream, SSE_HEADERS } from "@/lib/sse";
import { store } from "@/lib/store";
import { isWithdrawn, WITHDRAWN_MESSAGE } from "@/lib/withdrawn";

/**
 * POST /api/runs: start a live run (architecture §7). Responds with the run's
 * SSE stream, or `{runId}` when the client asks for JSON. Limits, run
 * locking and the background pipeline live in `beginRun` (shared with MCP).
 */
export const maxDuration = 300;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(request: Request) {
  const parsed = RunRequestBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  const wantsJson = (request.headers.get("accept") ?? "").includes("application/json");
  // A tested app, by name or by a URL on its sites, opens its tested guide: no run, nothing spent.
  const known = parsed.data.regenerate ? undefined : knownGuideFor(parsed.data.query);
  if (known && wantsJson) return json({ url: `/guides/${known}`, tested: true }, 200);
  if (!parsed.data.regenerate && isWithdrawn(candidateSlug(parsed.data.query)))
    return json({ error: WITHDRAWN_MESSAGE }, 409);
  const s = store();
  // So does an app with a guide from the last 7 days: the page opens it at once, without the run
  // page, its event stream and its "Opening it…" pause (the pipeline would only replay the guide).
  if (wantsJson && !parsed.data.regenerate) {
    const slug = guideSlug(candidateSlug(parsed.data.query), parsed.data.inputs);
    if (!slug.includes("~") && (await freshGuide(s, slug, new Date()).catch(() => null)))
      return json({ url: `/guides/${slug}`, cached: true }, 200);
  }

  const r = await beginRun(parsed.data, request.headers, s);
  if (!r.ok) return json({ error: r.error }, r.status, r.retryAfterS ? { "Retry-After": String(r.retryAfterS) } : {});
  return wantsJson
    ? json({ runId: r.runId, url: `/runs/${r.runId}` }, 202)
    : new Response(replayStream(s, r.runId, 0, { signal: request.signal }), { headers: SSE_HEADERS });
}
