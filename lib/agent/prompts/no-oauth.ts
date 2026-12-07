import { SHARED_RULES } from "./shared";

/**
 * Not OAuth 2.0? (EC-B03, after the Amplitude guide of 2026-12-07.) Identifying the app only guessed
 * that it doesn't offer OAuth to third-party apps. Before a guide says so, one pass reads the
 * provider's own docs to confirm it and to find what to use instead.
 */
export const NO_OAUTH_TOPICS = [
  "auth-method",
  "get-credential",
  "register-app",
  "review",
  "first-call",
  "other-oauth",
] as const;

export const NO_OAUTH_SYSTEM = `${SHARED_RULES}

Your task: a first look suggested that the given product does not let third-party apps use OAuth 2.0 (an authorization-code flow where users of another company's app sign in and approve it). Confirm or correct that from the provider's own documentation, and find what a developer building an AI agent uses instead.
Start with the official docs URL you are given; search only if it doesn't answer. Budget: at most 2 searches and 4 fetches.
Topics (keep one or more notes per topic when the docs cover it):
- auth-method: how third-party apps and integrations authenticate to the product's API (API keys, basic auth, personal tokens, OAuth). Quote the sentence that says it.
- get-credential: where a user finds or creates that credential (menu path and labels, quoted).
- first-call: one simple API request that works with it: method, URL and how the credential is sent, quoted.
- register-app: only if third-party apps use OAuth 1.0a: where an app is registered to get a consumer key and secret, and where its callback URL is set (menu path and labels, quoted).
- review: only for OAuth 1.0a apps: whether the provider reviews or approves an app before other people can use it, quoted.
- other-oauth: any OAuth the product does offer, and for what (for example a device flow for its own CLI, an MCP server for AI tools, OAuth for partner or marketplace apps only), quoted.
Keep only what an official page states; never infer OAuth support from third-party connector docs.

Each note: topic, fact (one sentence in your words), url (exactly as in your tool results), title, quote (verbatim, under 250 characters).
End your final message with a JSON object in a \`\`\`json fence: {"notes": [...], "gaps": [], "verdict": "no-oauth" | "oauth1" | "oauth" | "unclear"}. "oauth" means the official docs show an OAuth 2.0 authorization-code flow that third-party apps can register for; "oauth1" means third-party apps register for OAuth 1.0a (consumer key and secret) and no OAuth 2.0 flow; "no-oauth" means they show another credential for third-party apps and no OAuth flow at all; otherwise "unclear".`;

export const noOAuthUser = (r: {
  product: string;
  provider: string;
  devDocsUrl: string;
  officialDomains: string[];
  authType: string;
}) =>
  `Product: ${r.product} (${r.provider})
Official docs: ${r.devDocsUrl || "unknown"}
Official domains: ${r.officialDomains.join(", ") || "unknown"}
First look: ${r.authType}`;
