import type { RunEvent } from "@/lib/schema/events";
import { keys } from "@/lib/store/keys";
import type { Store } from "@/lib/store";

/**
 * Server-sent events for runs (architecture §7): `id` is the event's index
 * in the run's list, so a client can resume with Last-Event-ID; a comment
 * heartbeat every 15 s keeps intermediaries from closing the stream.
 */
export const HEARTBEAT_MS = 15_000;
export const POLL_MS = 1_000;
export const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
} as const;

export const formatEvent = (e: RunEvent, id: number) => `id: ${id}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;

const terminal = (e: RunEvent) => e.type === "run.done" || e.type === "run.error";

/**
 * Replays a run's stored events from `from`, then polls for new ones until a
 * terminal event or `maxMs`. Works for a reload mid-run and a second viewer.
 */
export function replayStream(
  s: Store,
  runId: string,
  from = 0,
  options: { maxMs?: number; signal?: AbortSignal } = {},
) {
  const encoder = new TextEncoder();
  const maxMs = options.maxMs ?? 290_000;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const started = Date.now();
      let next = from;
      let lastBeat = Date.now();
      try {
        while (!options.signal?.aborted && Date.now() - started < maxMs) {
          const events = await s.range<RunEvent>(keys.runEvents(runId), next);
          for (const e of events) controller.enqueue(encoder.encode(formatEvent(e, next++)));
          if (events.some(terminal)) break;
          if (Date.now() - lastBeat >= HEARTBEAT_MS) {
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
            lastBeat = Date.now();
          }
          await new Promise((r) => setTimeout(r, POLL_MS));
        }
      } catch (e) {
        // Client gone, or a storage error: close; the browser reconnects from the last event ID.
        if (!options.signal?.aborted) console.error("run.stream", runId, e instanceof Error ? e.message : e);
      }
      try {
        controller.close();
      } catch {
        /* already closed */
      }
    },
  });
}
