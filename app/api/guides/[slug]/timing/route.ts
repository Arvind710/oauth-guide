import { loadTimeline } from "@/lib/guides";
import { readTiming, TimingReport, timingFields } from "@/lib/lab/timing";
import { clientIp, hashIp, rateLimiter } from "@/lib/ratelimit";
import { store } from "@/lib/store";
import { keys } from "@/lib/store/keys";

/**
 * GET /api/guides/{slug}/timing: what developers reported for each step.
 * POST: one report, {stepId, took: "less" | "about" | "more", amount?}.
 * Counts and sums only, per guide and step: no text, no IP. Shares the
 * feedback rate limit (20 per address per hour).
 */
export async function GET(_request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const s = store();
  if (!(await loadTimeline(slug, s))) return Response.json({ error: "Unknown guide." }, { status: 404 });
  const timing = readTiming(await s.hgetall(keys.timing(slug)).catch(() => ({})));
  return Response.json(timing, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } });
}

export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const parsed = TimingReport.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid report." }, { status: 400 });

  const s = store();
  const limit = await rateLimiter("fb", s).limit(hashIp(clientIp(request.headers)));
  if (!limit.success)
    return Response.json(
      { error: "Too many reports from this address; try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((limit.reset - Date.now()) / 1000)) } },
    );

  const guide = await loadTimeline(slug, s);
  if (!guide) return Response.json({ error: "Unknown guide." }, { status: 404 });
  if (!guide.phases.some((p) => p.steps.some((st) => st.id === parsed.data.stepId)))
    return Response.json({ error: "Unknown step." }, { status: 404 });
  for (const [field, by] of timingFields(parsed.data)) await s.hincr(keys.timing(slug), field, by);
  return Response.json({ ok: true, persisted: s.persistent }, { status: 201 });
}
