import { z } from "zod";
import { metered, meter } from "@/lib/copilot/meter";
import { copilotModel } from "@/lib/copilot/model";
import { hasAnthropic } from "@/lib/env";
import { runLabCopilot } from "@/lib/lab/copilot";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { loadTimeline } from "@/lib/guides";
import { cleanAnswers, invalidReason } from "@/lib/lab/path";
import { cleanInputs } from "@/lib/lab/templates";
import { clientIp, hashIp, rateLimiter } from "@/lib/ratelimit";
import { store } from "@/lib/store";

/**
 * POST /api/lab/copilot: one copilot turn on a timeline guide, streamed as
 * SSE (`activity`, `action`, `answer`, `error`). The paid fallback: the page
 * matches pasted errors against the guide's pitfalls for free first. Its own
 * hourly limit (`labchat`) and the shared cost meter; the browser sends the
 * last 12 messages, path, details, done steps and current step each turn,
 * and none of it is stored.
 */
export const maxDuration = 60;

const text = (max: number) => z.string().trim().max(max);
const Body = z.object({
  slug: z.string().max(80),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: text(4000).min(1) }))
    .min(1)
    .max(12)
    .refine((m) => m.at(-1)?.role === "user", "The last message must be the developer's."),
  /** Answers by question ID; checked against the guide's own questions below. */
  answers: z.record(z.string().max(40), z.array(text(300)).max(20)),
  /** Details by field ID; unknown fields are dropped. */
  inputs: z.record(z.string().max(40), text(300)).default({}),
  stepId: z.string().max(80).optional(),
  /** Steps marked done in this browser; unknown IDs are ignored. */
  done: z.array(z.string().max(80)).max(200).default([]),
  /** A screenshot for the latest message: base64, at most about 1.5 MB decoded. */
  image: z
    .object({
      mediaType: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
      data: z
        .string()
        .max(2_000_000)
        .regex(/^[A-Za-z0-9+/]+={0,2}$/, "The screenshot must be base64."),
    })
    .optional(),
});

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  const { slug, messages, stepId } = parsed.data;
  const guide = await loadTimeline(slug);
  if (!guide) return json({ error: "Unknown guide." }, 404);
  const choice = cleanAnswers(guide, parsed.data.answers);
  const inputs = cleanInputs(guide, parsed.data.inputs);
  if (invalidReason(guide, choice)) return json({ error: "That combination of answers isn't possible." }, 400);
  if (!hasAnthropic()) return json({ error: "The copilot is not configured on this deployment." }, 503);

  const s = store();
  const limit = await rateLimiter("labchat", s).limit(hashIp(clientIp(request.headers)));
  if (!limit.success)
    return json({ error: "You've reached the hourly copilot limit; the guide itself is still here." }, 429, {
      "Retry-After": String(Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000))),
    });

  const m = meter("copilot.summary", `lab copilot ${slug}`);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: { type: string }) =>
        controller.enqueue(encoder.encode(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`));
      let outcome = "answered";
      let error: string | undefined;
      try {
        for await (const e of runLabCopilot(guide, messages, {
          model: metered(copilotModel(), m.onUsage),
          choice,
          inputs,
          done: parsed.data.done.filter((id) => guide.phases.some((p) => p.steps.some((x) => x.id === id))),
          others: labSlugs().map((x) => loadLabGuide(x)!),
          ...(parsed.data.image ? { image: parsed.data.image } : {}),
          ...(stepId ? { stepId } : {}),
        })) {
          if (e.type === "answer" && e.notCovered) outcome = "not_covered";
          send(e);
        }
      } catch (e) {
        outcome = "error";
        error = e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 300) : "unknown";
        send({
          type: "error",
          message: "The copilot couldn't answer just now. The guide is unaffected; try again.",
        } as never);
      } finally {
        controller.close();
        await m.done(outcome, {
          slug,
          lab: true,
          ...(parsed.data.image ? { image: true } : {}),
          ...(error ? { error } : {}),
        });
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
