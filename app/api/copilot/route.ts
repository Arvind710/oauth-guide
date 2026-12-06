import { z } from "zod";
import { runCopilot } from "@/lib/copilot/loop";
import { metered, meter } from "@/lib/copilot/meter";
import { copilotModel } from "@/lib/copilot/model";
import { cleanState } from "@/lib/copilot/navigator";
import { hasAnthropic } from "@/lib/env";
import { lookupError } from "@/lib/error-lookup";
import { loadGuideVersion } from "@/lib/guides";
import { clientIp, hashIp, rateLimiter } from "@/lib/ratelimit";
import { store } from "@/lib/store";

/**
 * POST /api/copilot: one copilot turn (A20, A32), streamed as SSE events
 * (`activity`, `action`, `answer`, `error`). Stateless: the browser sends the
 * chat and navigator state with each turn, and nothing from them is stored
 * (only the hashed-IP rate-limit counter is written).
 */
export const maxDuration = 60;

const Body = z.object({
  slug: z.string().max(80),
  version: z.string().length(26),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1).max(4000) }))
    .min(1)
    .max(24)
    .refine((m) => m.at(-1)?.role === "user", "The last message must be the developer's."),
  state: z.object({ at: z.string().optional(), done: z.array(z.string()).max(200).default([]) }).default({ done: [] }),
});

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  const { slug, version, messages } = parsed.data;
  if (!hasAnthropic()) return json({ error: "The copilot is not configured on this deployment." }, 503);

  const s = store();
  const limit = await rateLimiter("chat", s).limit(hashIp(clientIp(request.headers)));
  if (!limit.success)
    return json({ error: "You've reached the hourly copilot limit; the guide itself is still here." }, 429, {
      "Retry-After": String(Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000))),
    });

  const loaded = await loadGuideVersion(slug, version, s);
  if (!loaded) return json({ error: "Unknown guide." }, 404);
  const { guide } = loaded;
  const m = meter("copilot.summary", `copilot ${slug}`);
  const origin = new URL(request.url).origin;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: { type: string }) =>
        controller.enqueue(encoder.encode(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`));
      let outcome = "answered";
      let error: string | undefined;
      try {
        for await (const e of runCopilot(guide, messages, {
          model: metered(copilotModel(), m.onUsage),
          guideUrl: `${origin}/guides/${slug}/v/${version}`,
          state: cleanState(parsed.data.state, guide),
          lookupError: (text) => lookupError(text, s),
        })) {
          if (e.type === "answer" && e.notCovered) outcome = "not_covered";
          send(e);
        }
      } catch (e) {
        outcome = "error";
        // The error's own message (model or store), never the chat text.
        error = e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 300) : "unknown";
        send({
          type: "error",
          message: "The copilot couldn't answer just now. The guide is unaffected; try again.",
        } as never);
      } finally {
        controller.close();
        await m.done(outcome, { slug, ...(error ? { error } : {}) });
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
