import { z } from "zod";
import { metered, meter } from "@/lib/copilot/meter";
import { copilotModel } from "@/lib/copilot/model";
import { researchFollowUp } from "@/lib/copilot/research";
import { hasAnthropic } from "@/lib/env";
import { loadGuide } from "@/lib/guides";
import { clientIp, consumeDailyCap, hashIp, rateLimiter } from "@/lib/ratelimit";
import { store } from "@/lib/store";

/**
 * POST /api/lab/research: "Research it" from a timeline guide's copilot, after
 * the developer confirms. One narrow question, researched and self-checked
 * like the earlier copilot's follow-ups (lib/copilot/research.ts), against the
 * guide's research record. The answer is shown in the chat, labelled
 * "Researched, not tested", and is not saved into the guide: timeline guides
 * change only through review. Counts as a generation for rate limits and the
 * daily cap.
 */
export const maxDuration = 300;

const Body = z.object({
  slug: z.string().max(80),
  question: z.string().trim().min(5).max(200),
});

const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  const { slug, question } = parsed.data;
  if (!hasAnthropic()) return json({ error: "Research is not configured on this deployment." }, 503);

  const s = store();
  // The research record behind the timeline guide: its claims are reserved so new IDs never collide.
  const base = await loadGuide(slug, s);
  if (!base || base.guide.pattern === "NOT_OAUTH2") return json({ error: "Unknown guide." }, 404);

  const limit = await rateLimiter("gen", s).limit(hashIp(clientIp(request.headers)));
  if (!limit.success) return json({ error: "You've reached the hourly limit for research." }, 429);
  const cap = await consumeDailyCap(s);
  if (!cap.success) return json({ error: "Today's research capacity is used up." }, 429);

  const m = meter("followup.summary", `lab research ${slug}`);
  try {
    const out = await researchFollowUp(metered(copilotModel(), m.onUsage), base.guide, question);
    const fu = out.guide.sections.followUps.at(-1)!;
    await m.done("done", { slug, lab: true, claims: fu.claims.length });
    return json(
      {
        topic: fu.topic,
        answeredAt: fu.answeredAt,
        claims: fu.claims.map((c) => ({
          id: c.id,
          text: c.text,
          tag: c.tag,
          check: c.check.status,
          sources: c.sources.map((x) => ({ url: x.url, title: x.title })),
        })),
      },
      200,
    );
  } catch (e) {
    await m.done("error", { slug, lab: true, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    return json({ error: "Research failed. Try again later." }, 502);
  }
}
