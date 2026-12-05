import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";

/** Minimal synthetic API responses for tests (no network). */
export function message(
  content: unknown[],
  stop_reason: string = "end_turn",
  extra: Partial<BetaMessage> = {},
): BetaMessage {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-5-5",
    content,
    stop_reason,
    stop_sequence: null,
    stop_details: null,
    container: null,
    context_management: null,
    diagnostics: null,
    usage: {
      input_tokens: 1000,
      output_tokens: 200,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
      server_tool_use: { web_search_requests: 1, web_fetch_requests: 0 },
    },
    ...extra,
  } as unknown as BetaMessage;
}

export const text = (t: string) => ({ type: "text", text: t, citations: null });

export const searchResult = (urls: { url: string; title: string }[]) => ({
  type: "web_search_tool_result",
  tool_use_id: "srvtoolu_1",
  content: urls.map((u) => ({
    type: "web_search_result",
    url: u.url,
    title: u.title,
    encrypted_content: "x",
    page_age: null,
  })),
});

export const fetchResult = (url: string, title = "Page") => ({
  type: "web_fetch_tool_result",
  tool_use_id: "srvtoolu_2",
  content: {
    type: "web_fetch_result",
    url,
    retrieved_at: null,
    content: { type: "document", title, source: { type: "text", media_type: "text/plain", data: "" }, citations: null },
  },
});
