import { beginRun, RunRequestBody } from "@/lib/agent/begin-run";
import { knownGuideFor } from "@/lib/agent/known-guide";
import { replayStream, SSE_HEADERS } from "@/lib/sse";
import { store } from "@/lib/store";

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
  const s = store();

  const r = await beginRun(parsed.data, request.headers, s);
  if (!r.ok) return json({ error: r.error }, r.status, r.retryAfterS ? { "Retry-After": String(r.retryAfterS) } : {});
  return wantsJson
    ? json({ runId: r.runId, url: `/runs/${r.runId}` }, 202)
    : new Response(replayStream(s, r.runId, 0, { signal: request.signal }), { headers: SSE_HEADERS });
}
