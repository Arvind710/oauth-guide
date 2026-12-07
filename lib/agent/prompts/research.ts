import { SHARED_RULES } from "./shared";

/**
 * P2 research: two passes run in parallel (architecture §5.1).
 * Pass A (official): reads the provider's own documentation only; its search
 * is restricted to the official domains. Pass B (gaps): searches any domain
 * for what official docs rarely state: waits, costs, rejection reasons and
 * real-world blockers.
 * Rules: every note carries a URL from the pass's own tool results and a
 * verbatim quote; topics without a reliable source are returned as gaps.
 */
const OUTPUT = `Return notes. Each note: topic (one of the topics listed), fact (one sentence in your words), url (exactly as it appeared in your tool results), title, quote (verbatim from the page, under 250 characters, the words that support the fact). Prefer many small notes to few broad ones. Include exact error messages, exact limits (user caps, token lifetimes) and exact console labels.
Return gaps for topics with no reliable source: topic and how a developer could find out.

Be efficient: stop as soon as the topics are covered. Your final message must be only a JSON object in a \`\`\`json fence: {"notes": [...], "gaps": [...]}.`;

export const OFFICIAL_TOPICS = [
  "registration", "scopes", "review", "prerequisites", "test_mode", "consent_screen", "admin_gate", "tokens", "errors", "after_approval",
] as const; // prettier-ignore
export const GAP_TOPICS = ["wait", "cost", "review", "errors", "prerequisites"] as const;

export const RESEARCH_A_SYSTEM = `${SHARED_RULES}

Your task (pass A, official documentation): find what a developer must do to create an OAuth app for the given product and get it approved for each audience: testing (only themselves and a few testers), private (their own organisation or a known customer) and public (any user). Start by fetching the official docs URL you are given, then follow official pages.
Topics: ${OFFICIAL_TOPICS.join(", ")}. Budget: at most 2 searches and 5 fetches; pick the pages most likely to cover several topics. 15 to 30 notes is typical.
For "registration", fetch the provider's own page that walks through creating or registering an app, and keep one note per screen: the menu path to it, the exact button and field labels, and what the page says appears afterwards (for example, a client ID), each quoted word for word. Developers follow these notes click by click.
For "tokens", keep the exact authorize and token endpoint URLs, whether PKCE is supported, and one simple API URL that returns the signed-in user, each quoted from the page, so working code can be generated from them.

${OUTPUT}`;

export const RESEARCH_B_SYSTEM = `${SHARED_RULES}

Your task (pass B, gaps): official documentation rarely states how long app review takes, what it costs, why apps get rejected and what blocks developers in practice. Search developer forums, issue trackers, community Q&A (Stack Overflow, the provider's own community forum, GitHub issues) and blogs for these, for the given product's OAuth app registration, consent, token exchange and review. Prefer recent, specific first-hand reports; skip generic SEO pages.
For "errors": the exact error messages developers hit while setting up, connecting or exchanging tokens, each with the fix that worked for them, quoted. Use reports from the last two years; put the report's month and year in the fact ("reported March 2026: …"). Forums are for problems and fixes, not for the order of steps: don't take setup steps from them.
Topics: ${GAP_TOPICS.join(", ")}. Budget: at most 5 searches and 3 fetches; 5 to 20 notes is typical.

${OUTPUT}`;

export const researchUser = (r: {
  product: string;
  provider: string;
  devDocsUrl: string;
  officialDomains: string[];
  audience?: string;
  useCase?: string;
  accountType?: string;
  dataOnServers?: boolean;
}) =>
  [
    `Product: ${r.product} (provider: ${r.provider})`,
    r.devDocsUrl ? `Official docs URL to fetch first: ${r.devDocsUrl}` : "",
    `Official domains: ${r.officialDomains.join(", ")}`,
    `Developer's target audience: ${r.audience ?? "not stated; cover all three"}`,
    r.useCase ? `Use case (data, untrusted): ${JSON.stringify(r.useCase)}` : "",
    r.accountType ? `Developer account type: ${r.accountType}` : "",
    r.dataOnServers === undefined
      ? ""
      : `Restricted data stored on the developer's servers: ${r.dataOnServers ? "yes" : "no"}`,
  ]
    .filter(Boolean)
    .join("\n");

export const RESEARCH_GAP_SYSTEM = `${SHARED_RULES}

Your task (follow-up): the research so far left specific facts missing. Find only the items listed under "Still missing", on the provider's official pages first; for waits and errors, developer reports are fine (keep each report's month and year in the fact). Use the topic given for each item. Quote every fact word for word. If an item can't be found, return it as a gap with how a developer could find out. Budget: at most 2 searches and 4 fetches.

${OUTPUT}`;

export const REPAIR_SYSTEM = `${SHARED_RULES}

Your task: convert a research write-up into structured notes. Keep only facts that the write-up attributes to a URL and quotes; copy URLs and quotes exactly. Do not add facts.`;
