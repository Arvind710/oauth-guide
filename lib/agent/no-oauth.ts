import { textOf, type ModelClient } from "./anthropic";
import { NO_OAUTH_SYSTEM, noOAuthUser } from "./prompts/no-oauth";
import { acceptNotes, officialDomainsOf, runPass } from "./research";
import type { EvidenceNote, ResolveOutput } from "./types";

export type NoOAuthVerdict = "no-oauth" | "oauth1" | "oauth" | "unclear";

export interface NoOAuthResult {
  verdict: NoOAuthVerdict;
  notes: EvidenceNote[];
  seen: { url: string; title?: string }[];
}

/** The verdict in the final JSON; "unclear" when it is missing or garbled. */
export function readVerdict(text: string): NoOAuthVerdict {
  const m = [...text.matchAll(/"verdict"\s*:\s*"(no-oauth|oauth1|oauth|unclear)"/g)].at(-1);
  return (m?.[1] as NoOAuthVerdict | undefined) ?? "unclear";
}

/**
 * Confirm from the provider's own docs that third-party apps don't get OAuth 2.0, and find what
 * they use instead (one pass, official domains only, about $0.10). Notes are kept only when their
 * URL was read in this pass; `kind` comes from the domain.
 */
export async function confirmNoOAuth(model: ModelClient, r: ResolveOutput): Promise<NoOAuthResult> {
  const official = officialDomainsOf(r);
  const domains = official.length ? { allowed_domains: official } : {};
  const pass = await runPass(model, "noauth", NO_OAUTH_SYSTEM, noOAuthUser(r), [
    { type: "web_search_20260318", name: "web_search", max_uses: 2, ...domains },
    { type: "web_fetch_20260318", name: "web_fetch", max_uses: 4, ...domains },
  ]);
  const { notes } = acceptNotes(pass.out, pass.seen, official);
  const text = pass.raw.map((m) => textOf(m.content)).join("\n");
  return { verdict: readVerdict(text), notes, seen: pass.seen };
}
