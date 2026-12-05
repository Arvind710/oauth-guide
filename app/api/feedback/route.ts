import { z } from "zod";
import { loadGuideVersion } from "@/lib/guides";
import { clientIp, hashIp, rateLimiter } from "@/lib/ratelimit";
import { AudienceStage } from "@/lib/schema/guide";
import { store } from "@/lib/store";
import { keys } from "@/lib/store/keys";

/**
 * POST /api/feedback: "Did this match your experience?" per stage (A27).
 * Stores counters only, per guide version: no text, no IP (A32).
 */
const Body = z.object({
  slug: z.string().max(80),
  version: z.string().length(26),
  stage: AudienceStage,
  matched: z.boolean(),
});

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid feedback." }, { status: 400 });
  const { slug, version, stage, matched } = parsed.data;

  const s = store();
  const limit = await rateLimiter("fb", s).limit(hashIp(clientIp(request.headers)));
  if (!limit.success)
    return Response.json(
      { error: "Too much feedback from this address; try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((limit.reset - Date.now()) / 1000)) } },
    );

  if (!(await loadGuideVersion(slug, version, s))) return Response.json({ error: "Unknown guide." }, { status: 404 });
  await s.hincr(keys.feedback(slug, version), `${stage}:${matched ? "yes" : "no"}`);
  return Response.json({ ok: true, persisted: s.persistent }, { status: 201 });
}
