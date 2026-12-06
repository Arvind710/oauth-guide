import { guideChanged } from "@/lib/guide-cache";
import { z } from "zod";
import { metered, meter } from "@/lib/copilot/meter";
import { copilotModel } from "@/lib/copilot/model";
import { researchFollowUp } from "@/lib/copilot/research";
import { hasAnthropic } from "@/lib/env";
import { loadGuide, saveGuideVersion } from "@/lib/guides";
import { clientIp, consumeDailyCap, hashIp, rateLimiter } from "@/lib/ratelimit";
import { Guide } from "@/lib/schema/guide";
import { store } from "@/lib/store";

/**
 * POST /api/copilot/research: "Research it?" after the developer confirms
 * (A32). Researches one question for the guide's latest version and saves
 * the result as a new version. Counts as a generation for rate limits.
 */
export const maxDuration = 300;

const Body = z.object({
  slug: z.string().max(80),
  version: z.string().length(26),
  question: z.string().trim().min(5).max(200),
});

const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  const { slug, version, question } = parsed.data;
  if (!hasAnthropic()) return json({ error: "Research is not configured on this deployment." }, 503);

  const s = store();
  const current = await loadGuide(slug, s);
  if (!current) return json({ error: "Unknown guide." }, 404);
  if (current.guide.version !== version)
    return json({ error: "This guide has a newer version; reload it first.", latest: current.guide.version }, 409);

  const limit = await rateLimiter("gen", s).limit(hashIp(clientIp(request.headers)));
  if (!limit.success) return json({ error: "You've reached the hourly limit for research and new guides." }, 429);
  const cap = await consumeDailyCap(s);
  if (!cap.success) return json({ error: "Today's research capacity is used up." }, 429);

  const m = meter("followup.summary", `follow-up ${slug}`);
  try {
    const out = await researchFollowUp(metered(copilotModel(), m.onUsage), current.guide, question);
    const valid = Guide.safeParse(out.guide);
    if (!valid.success) throw new Error(`invalid guide: ${valid.error.issues[0]?.path.join(".")}`);
    await saveGuideVersion(s, valid.data);
    guideChanged(valid.data.slug);
    await m.done("done", { slug, version: valid.data.version, claims: out.claimIds.length });
    const fu = valid.data.sections.followUps.at(-1)!;
    return json(
      {
        version: valid.data.version,
        url: `/guides/${slug}/v/${valid.data.version}#${fu.id}`,
        followUp: fu,
        persisted: s.persistent,
      },
      201,
    );
  } catch (e) {
    await m.done("error", { slug, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    return json({ error: "Research failed; the guide is unchanged. Try again later." }, 502);
  }
}
