import { after } from "next/server";
import { readQuoteHealth, refreshQuoteHealth } from "@/lib/health/quotes";
import { loadTimeline } from "@/lib/guides";
import { store } from "@/lib/store";

/**
 * GET /api/guides/{slug}/health: the guide's last source check (which claims'
 * quotes are no longer on their pages). Fetched by the guide page in the
 * browser, so library pages stay static. If the check is over a week old, a
 * new one runs after the response (lib/health/quotes.ts); nothing is paid.
 */
export const maxDuration = 120;

export async function GET(_request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const s = store();
  const guide = await loadTimeline(slug, s);
  if (!guide) return Response.json({ error: "Unknown guide." }, { status: 404 });
  const health = await readQuoteHealth(s, slug).catch(() => null);
  after(() => refreshQuoteHealth(s, guide).catch(() => null));
  return Response.json(health ?? { checkedOn: null, changed: [], unreadable: 0 }, {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
