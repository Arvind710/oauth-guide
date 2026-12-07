import { extractJson, seenUrls, textOf, type ModelClient, type ModelResult } from "./anthropic";
import { RESOLVE_SYSTEM, resolveUser } from "./prompts/resolve";
import { ResolveOutput } from "./types";

/** P1 resolve: product, provider, docs URL, auth type, ambiguity (A15). */
export async function resolve(
  model: ModelClient,
  query: string,
  key = "resolve",
): Promise<{ out: ResolveOutput; result: ModelResult }> {
  const result = await model.call({
    key,
    stage: "resolve",
    system: RESOLVE_SYSTEM,
    messages: [{ role: "user", content: resolveUser(query) }],
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3 }],
  });
  const parsed = ResolveOutput.safeParse(extractJson(textOf(result.final.content)));
  if (!parsed.success) throw new Error("Could not read the resolve result.");
  const out = parsed.data;
  out.slug = slugify(out.slug || out.product);
  // The docs URL must come from this call's search results or an official domain.
  const seen = new Set(seenUrls(result.responses).map((s) => s.url));
  if (!seen.has(out.devDocsUrl) && !isOnDomains(out.devDocsUrl, out.officialDomains)) out.devDocsUrl = "";
  return { out, result };
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 40) || "app"
  );
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** True when the URL's host is one of the domains or a subdomain of one. */
export function isOnDomains(url: string, domains: string[]): boolean {
  const host = hostOf(url);
  if (!host) return false;
  return domains.some((d) => {
    const domain = d
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "");
    return host === domain || host.endsWith(`.${domain}`);
  });
}

/** The registrable part of a host, approximately (last two labels). */
export const baseDomain = (host: string) => host.split(".").slice(-2).join(".");
