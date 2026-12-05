import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { ModelClient, ModelResult } from "@/lib/agent/anthropic";
import type { ProbeFetch, ProbeResponse } from "@/lib/agent/probes";

/**
 * Recording wrappers for fixtures: every model result by call key and every
 * probe response by URL. Encrypted search content and fetched page bodies
 * are dropped: replay doesn't need them and they bloat the repo.
 */
export interface Recording {
  calls: Record<string, ModelResult>;
  probes: Record<string, ProbeResponse>;
}

function slim(m: BetaMessage): BetaMessage {
  const content = m.content.map((b) => {
    if (b.type === "web_search_tool_result" && Array.isArray(b.content))
      return { ...b, content: b.content.map((r) => ({ ...r, encrypted_content: "" })) };
    if (b.type === "web_fetch_tool_result" && b.content.type === "web_fetch_result")
      return {
        ...b,
        content: {
          ...b.content,
          content: { ...b.content.content, source: { type: "text", media_type: "text/plain", data: "" } },
        },
      };
    if (b.type === "thinking") return { ...b, thinking: "", signature: "" };
    return b;
  });
  return { ...m, content } as BetaMessage;
}

export function recorder(
  model: ModelClient,
  probe: ProbeFetch,
): { model: ModelClient; probe: ProbeFetch; recording: Recording } {
  const recording: Recording = { calls: {}, probes: {} };
  return {
    recording,
    model: {
      async call(c) {
        const r = await model.call(c);
        recording.calls[c.key] = { ...r, responses: r.responses.map(slim), final: slim(r.final) };
        return r;
      },
    },
    probe: async (url) => {
      try {
        const r = await probe(url);
        recording.probes[url] = { ...r, body: r.body.slice(0, 4000) };
        return r;
      } catch (e) {
        recording.probes[url] = { url, status: -1, body: String(e) };
        throw e;
      }
    },
  };
}

export function replayer(rec: Recording): { model: ModelClient; probe: ProbeFetch } {
  return {
    model: {
      async call(c) {
        const r = rec.calls[c.key];
        if (!r) throw new Error(`No recorded response for ${c.key}`);
        return r;
      },
    },
    probe: async (url) => {
      const r = rec.probes[url];
      if (!r || r.status === -1) throw new Error(r?.body ?? `No recorded probe for ${url}`);
      return r;
    },
  };
}
