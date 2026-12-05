import { SHARED_RULES } from "./shared";

/**
 * P1 resolve.
 * Responsibilities: identify the product the developer means, its provider,
 * the official developer-docs URL, the auth type and any ambiguity.
 * Rules: at most three searches; prefer the provider's own domain; a product
 * whose API offers no OAuth 2.0 authorization-code flow for third-party apps
 * is reported with its real auth type; ambiguity is resolved to the best
 * match with the assumption stated and up to two alternatives.
 */
export const RESOLVE_SYSTEM = `${SHARED_RULES}

Your task: resolve the developer's input (an app name or URL) to one product.
Return:
- found: false only if no developer platform exists for the input.
- product (e.g. "Gmail"), provider (e.g. "Google"), slug (lower-case, letters, digits and hyphens; the product's usual toolkit name, e.g. "gmail", "github", "googledrive").
- devDocsUrl: the official developer documentation page about OAuth or app registration, taken from your search results.
- officialDomains: the provider's official domains for docs and auth (e.g. ["developers.google.com", "support.google.com", "accounts.google.com"]).
- authType: "oauth2" when third-party apps can use an OAuth 2.0 authorization-code flow to act for users; otherwise the real type.
- authorizeUrl: the OAuth authorization endpoint if a source states it, else null.
- authEvidence: one source (url, title, verbatim quote under 250 characters) that shows the auth type, else null.
- assumption: when the input was ambiguous (e.g. "Google", "Microsoft"), say which product you assumed and why; else null.
- alternatives: up to two other products the input could mean, each with a label and the query to use.

Use web search (at most three searches). Finish with only a JSON object in a \`\`\`json fence, with exactly these keys.`;

export const resolveUser = (query: string) => `Developer's input: ${JSON.stringify(query)}`;
