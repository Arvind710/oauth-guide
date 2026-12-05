import { replayStream, SSE_HEADERS } from "@/lib/sse";
import { store } from "@/lib/store";
import { keys } from "@/lib/store/keys";

/**
 * GET /api/runs/[id]/events: replay a run's events, then follow it live
 * (architecture §7). `Last-Event-ID` or `?from=` resumes after a reconnect.
 */
export const maxDuration = 300;

export async function GET(request: Request, ctx: RouteContext<"/api/runs/[id]/events">) {
  const { id } = await ctx.params;
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id)) return Response.json({ error: "Unknown run." }, { status: 404 });
  const url = new URL(request.url);
  const last = request.headers.get("last-event-id");
  const from = last !== null ? Number(last) + 1 : Number(url.searchParams.get("from") ?? 0);
  const s = store();
  if ((await s.get(keys.runMeta(id))) === null && (await s.range(keys.runEvents(id), 0)).length === 0)
    return Response.json({ error: "Unknown or expired run." }, { status: 404 });
  return new Response(replayStream(s, id, Number.isFinite(from) && from >= 0 ? from : 0, { signal: request.signal }), {
    headers: SSE_HEADERS,
  });
}
