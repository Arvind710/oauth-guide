import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type {
  BetaContentBlock,
  BetaMessage,
  BetaMessageParam,
  BetaToolUnion,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { z } from "zod";
import { emptyUsage, stageConfig, type ModelId, type StageName, type Usage } from "./models";

/**
 * The model call contract (architecture §5.3): streaming, effort per stage,
 * structured output, server-side refusal fallback, `pause_turn` continuation
 * and a cached system prompt. Stages call `ModelClient.call`; tests replace
 * the client with recorded responses.
 */
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";
export const MAX_PAUSE_CONTINUATIONS = 3;

export interface ModelCall {
  /** Stable key for this call within a run (e.g. "draft.g2"); used by fixtures. */
  key: string;
  stage: StageName;
  system: string;
  messages: BetaMessageParam[];
  tools?: BetaToolUnion[];
  /** Zod schema for structured output (`output_config.format`). */
  schema?: z.ZodType;
  /** Called with each content block as the stream completes it (searches and page reads, live). */
  onBlock?: (b: BetaContentBlock) => void;
}

export interface ModelResult {
  /** Every response of the call, including paused turns (their tool results count for INV-4). */
  responses: BetaMessage[];
  final: BetaMessage;
  model: ModelId;
  usage: Usage;
}

export interface ModelClient {
  call(c: ModelCall): Promise<ModelResult>;
}

export class ModelStopError extends Error {
  constructor(
    readonly code: "refusal" | "max_tokens" | "paused" | "invalid_output",
    message: string,
    /** Usage of the failed call, so spend is still recorded. */
    readonly spent?: { model: ModelId; usage: Usage },
  ) {
    super(message);
  }
}

export function usageOf(m: BetaMessage): Usage {
  return {
    input: m.usage.input_tokens,
    output: m.usage.output_tokens,
    cacheRead: m.usage.cache_read_input_tokens ?? 0,
    cacheWrite: m.usage.cache_creation_input_tokens ?? 0,
    webSearches: m.usage.server_tool_use?.web_search_requests ?? 0,
  };
}

const sum = (a: Usage, b: Usage): Usage => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: a.cacheRead + b.cacheRead,
  cacheWrite: a.cacheWrite + b.cacheWrite,
  webSearches: a.webSearches + b.webSearches,
});

/** A function that sends one request and returns the final message (streamed in production). */
export type Send = (
  params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming,
  onBlock?: (b: BetaContentBlock) => void,
) => Promise<BetaMessage>;

export function streamingSend(client = new Anthropic()): Send {
  return (params, onBlock) => {
    const stream = client.beta.messages.stream(params);
    if (onBlock)
      stream.on("contentBlock", (b) => {
        try {
          onBlock(b);
        } catch {
          // the feed is best-effort; never fail a call for it
        }
      });
    return stream.finalMessage();
  };
}

/**
 * Runs one stage call: resends paused server-tool turns (≤ 3), then checks
 * the stop reason before any content is read.
 */
export async function runCall(send: Send, c: ModelCall): Promise<ModelResult> {
  const cfg = stageConfig(c.stage);
  const format = c.schema ? betaZodOutputFormat(c.schema) : undefined;
  const messages = [...c.messages];
  const responses: BetaMessage[] = [];
  let usage = emptyUsage();

  for (let attempt = 0; attempt <= MAX_PAUSE_CONTINUATIONS; attempt++) {
    const response = await send(
      {
        model: cfg.model,
        max_tokens: cfg.maxTokens,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        system: [{ type: "text", text: c.system, cache_control: { type: "ephemeral" } }],
        messages,
        ...(c.tools ? { tools: c.tools } : {}),
        output_config: {
          effort: cfg.effort,
          ...(format ? { format: { type: format.type, schema: format.schema } } : {}),
        },
      },
      c.onBlock,
    );
    responses.push(response);
    usage = sum(usage, usageOf(response));

    if (response.stop_reason === "pause_turn") {
      // Resend unchanged: the server sees the trailing server_tool_use and resumes.
      messages.push({
        role: "assistant",
        content: response.content as Exclude<BetaMessageParam["content"], undefined>,
      });
      continue;
    }
    if (response.stop_reason === "refusal")
      throw new ModelStopError(
        "refusal",
        `The model declined this step${response.stop_details?.category ? ` (${response.stop_details.category})` : ""}.`,
        { model: cfg.model, usage },
      );
    if (response.stop_reason === "max_tokens")
      throw new ModelStopError("max_tokens", "The model's answer was cut off at the output limit.", {
        model: cfg.model,
        usage,
      });
    return { responses, final: response, model: cfg.model, usage };
  }
  throw new ModelStopError("paused", `Still paused after ${MAX_PAUSE_CONTINUATIONS} continuations.`, {
    model: cfg.model,
    usage,
  });
}

export function anthropicClient(send: Send = streamingSend()): ModelClient {
  return { call: (c) => runCall(send, c) };
}

export const textOf = (blocks: BetaContentBlock[]) =>
  blocks
    .filter((b): b is Extract<BetaContentBlock, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");

/** Parse a structured-output response (the final text block) with its schema. */
export function parseStructured<T>(schema: z.ZodType<T>, m: BetaMessage): T {
  const text = textOf(m.content);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ModelStopError("invalid_output", "Structured output was not valid JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success)
    throw new ModelStopError(
      "invalid_output",
      `Structured output failed validation: ${parsed.error.issues[0]?.message}`,
    );
  return parsed.data;
}

/** Extract the last ```json fenced block (or a bare JSON object) from free text. */
export function extractJson(text: string): unknown {
  const fences = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)];
  const candidate =
    fences.length > 0 ? fences[fences.length - 1][1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    return undefined;
  }
}

/**
 * URLs present in web_search / web_fetch results across all responses of a
 * call. Only these can become sources (INV-4).
 */
export function seenUrls(responses: BetaMessage[]): { url: string; title?: string }[] {
  const out: { url: string; title?: string }[] = [];
  for (const r of responses)
    for (const b of r.content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content))
        for (const hit of b.content) out.push({ url: hit.url, title: hit.title });
      if (b.type === "web_fetch_tool_result" && b.content.type === "web_fetch_result")
        out.push({ url: b.content.url, title: b.content.content.title ?? undefined });
    }
  return out;
}

/** Count of server-tool errors (search or fetch) across responses: recorded as gaps. */
export function toolErrors(responses: BetaMessage[]): string[] {
  const out: string[] = [];
  for (const r of responses)
    for (const b of r.content) {
      if (b.type === "web_search_tool_result" && !Array.isArray(b.content)) out.push(`search: ${b.content.error_code}`);
      if (b.type === "web_fetch_tool_result" && b.content.type === "web_fetch_tool_result_error")
        out.push(`fetch: ${b.content.error_code}`);
    }
  return out;
}
