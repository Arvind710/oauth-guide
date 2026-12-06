import { z } from "zod";
import { metered, meter } from "@/lib/copilot/meter";
import { copilotModel } from "@/lib/copilot/model";
import { hasAnthropic } from "@/lib/env";
import { runLabCopilot } from "@/lib/lab/copilot";
import { loadLabGuide } from "@/lib/lab/load";
import { tierOf, validChoice } from "@/lib/lab/path";
import { DEFAULT_INPUTS } from "@/lib/lab/templates";
import { clientIp, hashIp, rateLimiter } from "@/lib/ratelimit";
import { ACCOUNT_TYPES, AUDIENCES } from "@/lib/schema/guide-v2";
import { store } from "@/lib/store";

/**
 * POST /api/lab/copilot: one copilot turn on a timeline guide, streamed as
 * SSE (`activity`, `action`, `answer`, `error`). The paid fallback: the page
 * matches pasted errors against the guide's pitfalls for free first. Same
 * hourly limit and cost meter as /api/copilot; the browser sends the chat,
 * path, details and current step each turn, and none of it is stored.
 */
export const maxDuration = 60;

const text = (max: number) => z.string().trim().max(max);
const Body = z.object({
  slug: z.string().max(80),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: text(4000).min(1) }))
    .min(1)
    .max(24)
    .refine((m) => m.at(-1)?.role === "user", "The last message must be the developer's."),
  choice: z.object({ account: z.enum(ACCOUNT_TYPES), audience: z.enum(AUDIENCES) }),
  inputs: z
    .object({
      appName: text(80),
      domain: text(120),
      supportEmail: text(120),
      redirectUri: text(300),
      scopes: z.array(text(200)).max(20),
      purpose: text(300),
    })
    .default(DEFAULT_INPUTS),
  stepId: z.string().max(80).optional(),
});

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  const { slug, messages, inputs, stepId } = parsed.data;
  const guide = loadLabGuide(slug);
  if (!guide) return json({ error: "Unknown guide." }, 404);
  const choice = { ...parsed.data.choice, tier: tierOf(guide, inputs.scopes) };
  if (!validChoice(choice).ok) return json({ error: "That path isn't possible." }, 400);
  if (!hasAnthropic()) return json({ error: "The copilot is not configured on this deployment." }, 503);

  const s = store();
  const limit = await rateLimiter("chat", s).limit(hashIp(clientIp(request.headers)));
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
        await m.done(outcome, { slug, lab: true, ...(error ? { error } : {}) });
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
