import type { BetaContentBlock } from "@anthropic-ai/sdk/resources/beta/messages/messages";

/**
 * The live feed (plan 2): turns a finished content block of a streamed model
 * call into a line for the run view: "Searched the web: …" or "Read …".
 * Only the tool's own input is shown (the query, the URL); never model text.
 */
export function stepOf(b: BetaContentBlock): { kind: "search" | "read"; text: string; url?: string } | null {
  if (b.type !== "server_tool_use") return null;
  const input = (b.input ?? {}) as { query?: unknown; url?: unknown };
  if (b.name === "web_search" && typeof input.query === "string")
    return { kind: "search", text: `the web for “${input.query.slice(0, 160)}”` };
  if (b.name === "web_fetch" && typeof input.url === "string" && /^https?:\/\//.test(input.url)) {
    let host = input.url;
    try {
      host = new URL(input.url).hostname.replace(/^www\./, "");
    } catch {
      // keep the raw URL
    }
    return {
      kind: "read",
      text: input.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 120) || host,
      url: input.url.slice(0, 500),
    };
  }
  return null;
}
