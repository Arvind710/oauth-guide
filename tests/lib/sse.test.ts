import { describe, expect, it } from "vitest";
import type { RunEvent } from "@/lib/schema/events";
import { formatEvent, replayStream } from "@/lib/sse";
import { keys } from "@/lib/store/keys";
import { MemoryStore } from "@/lib/store/memory";

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out;
    out += decoder.decode(value);
  }
}

const ev = (message: string): RunEvent => ({ type: "activity", stage: "research", message });

describe("replayStream", () => {
  it("replays stored events, then follows new ones until the run ends (reload mid-run)", async () => {
    const s = new MemoryStore();
    const key = keys.runEvents("R1");
    await s.append(key, ev("one"));
    await s.append(key, ev("two"));
    const reading = readAll(replayStream(s, "R1"));
    setTimeout(() => void s.append(key, ev("three")), 50);
    setTimeout(() => void s.append(key, { type: "run.done", slug: "x", version: "v", partial: false }), 1_200);
    const text = await reading;
    expect(text.match(/^id: \d+$/gm)).toEqual(["id: 0", "id: 1", "id: 2", "id: 3"]);
    expect(text).toContain('"message":"three"');
    expect(text.trim().endsWith('"partial":false}')).toBe(true);
  });

  it("resumes after a given event index (Last-Event-ID)", async () => {
    const s = new MemoryStore();
    const key = keys.runEvents("R2");
    for (const m of ["a", "b"]) await s.append(key, ev(m));
    await s.append(key, { type: "run.error", stage: "resolve", code: "not_found", message: "x", recoverable: true });
    const text = await readAll(replayStream(s, "R2", 1));
    expect(text).not.toContain('"message":"a"');
    expect(text.startsWith("id: 1\nevent: activity")).toBe(true);
  });

  it("formats SSE frames", () => {
    expect(formatEvent(ev("hi"), 7)).toBe(
      'id: 7\nevent: activity\ndata: {"type":"activity","stage":"research","message":"hi"}\n\n',
    );
  });
});
