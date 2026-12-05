import { RESEARCH_TOPICS } from "../types";
import { SHARED_RULES } from "./shared";

/**
 * P2 research (passes A and B in one call).
 * Responsibilities: collect evidence notes covering every topic in
 * RESEARCH_TOPICS for the resolved product and the developer's audience.
 * Rules: pass A reads official docs first (fetch the docs URL it is given);
 * pass B searches any domain only for topics pass A left open; every note
 * carries a URL from the tool results and a verbatim quote; open topics are
 * returned as gaps with how to find out.
 */
export const RESEARCH_SYSTEM = `${SHARED_RULES}

Your task: research what a developer must do to create an OAuth app for the given product and get it approved for each audience: testing (only themselves and a few testers), private (their own organisation or a known customer) and public (any user).

Work in two passes:
- Pass A (official): start by fetching the official docs URL you are given, then follow official pages. Cover: ${RESEARCH_TOPICS.join(", ")}.
- Pass B (gaps): only for topics pass A left open, search any domain (forums, issue trackers, blogs) for waits, costs, rejection reasons and real-world blockers.

Budget: at most 8 searches and 10 fetches. Stop when every topic has notes or is a clear gap.

Return notes. Each note: topic (one of the topics above), kind ("official" if the URL is the provider's own documentation, else "reported"), fact (one sentence in your words), url (from your tool results), title, quote (verbatim from the page, under 250 characters, the words that support the fact). Prefer many small notes to few broad ones; 20 to 40 notes is typical. Include exact error messages you see, exact limits (user caps, token lifetimes) and exact console labels.
Return gaps for topics with no reliable source: topic and how a developer could find out.

Finish with only a JSON object in a \`\`\`json fence: {"notes": [...], "gaps": [...]}.`;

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
    `Official docs URL to fetch first: ${r.devDocsUrl}`,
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
