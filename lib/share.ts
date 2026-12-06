import { DIFFICULTY_LABEL, TAG_LABEL } from "@/lib/render/labels";
import type { Guide, Owner, Pattern, Tag } from "@/lib/schema/guide";

/**
 * Share channels (A29, architecture §9): link-preview text, Open-in links,
 * MCP connection snippets and the paste-into-your-coding-agent block. All
 * pure, so the menu, the metadata and the tests agree.
 */

/** Pattern names as defined in product step 6. */
export const PATTERN_LABEL: Record<Pattern, string> = {
  P1: "Self-serve",
  P2: "Self-serve with warning",
  P3: "Scope-gated verification",
  P4: "Publisher and tenant-admin gated",
  P5: "Review required for multi-tenant",
  P6: "Per-instance app",
  NOT_OAUTH2: "Not OAuth 2.0",
};

/** Link-preview title: product + pattern. */
export const shareTitle = (g: Guide) => `${g.resolved.product}: ${PATTERN_LABEL[g.pattern]} (${g.pattern})`;

/** Link-preview description: the public-stage verdict line (or the hardest stage shown). */
export function shareDescription(g: Guide): string {
  const v = g.sections.verdict.byStage;
  const pick = v.find((s) => s.stage === "public") ?? v.at(-1);
  if (!pick) return `${g.resolved.product}: the path to an approved OAuth app, with evidence for every claim.`;
  const audience = pick.stage === "public" ? "Public app" : pick.stage === "private" ? "Private app" : "Testing";
  const label = DIFFICULTY_LABEL[pick.difficulty];
  // The reason usually starts with the label ("Very hard: review required…"); don't repeat it.
  const reason = pick.difficultyReason.startsWith(label) ? pick.difficultyReason : `${label}. ${pick.difficultyReason}`;
  return `${audience}: ${reason}`.slice(0, 300);
}

export const markdownUrl = (base: string, slug: string, version?: string) =>
  `${base}/guides/${slug}.md${version ? `?v=${version}` : ""}`;

export const mcpUrl = (base: string) => `${base}/api/mcp`;

/** The prompt an assistant opens with: read the guide's Markdown, then help follow it. */
export const assistantPrompt = (md: string) =>
  `Read ${md} and help me follow it to get my OAuth app set up and approved. Keep its evidence tags when you quote it.`;

/** Open-in links: each assistant opens with the prompt (which contains the .md URL). */
export function openInLinks(md: string): { name: string; href: string }[] {
  return openPromptIn(assistantPrompt(md));
}

/** The same assistants, opened with any prompt (an agent task, for example). */
export function openPromptIn(prompt: string): { name: string; href: string }[] {
  const q = encodeURIComponent(prompt);
  return [
    { name: "Claude", href: `https://claude.ai/new?q=${q}` },
    { name: "ChatGPT", href: `https://chatgpt.com/?q=${q}` },
    { name: "Perplexity", href: `https://www.perplexity.ai/search?q=${q}` },
  ];
}

/**
 * Connection snippets for coding agents (M7 outcome). Copyable configuration
 * rather than one-click install links, which could not be verified against
 * the vendors' current docs. The Claude Code command matches its CLI help;
 * `config` is the portable `mcpServers` entry VS Code documents for an HTTP
 * server (`.mcp.json`), which Cursor reads from `~/.cursor/mcp.json`
 * (per mcp-handler's client docs).
 */
export function mcpConnect(base: string) {
  const url = mcpUrl(base);
  return {
    url,
    claudeCode: `claude mcp add --transport http oauth-guide ${url}`,
    config: JSON.stringify({ mcpServers: { "oauth-guide": { type: "http", url } } }, null, 2),
  };
}

/** Who a step is handed back to, from the agent's point of view. */
const HANDBACK: Record<Owner, string> = {
  agent: "the agent",
  developer: "the developer",
  provider: "the provider",
  customer_admin: "the customer's admin",
};

/**
 * Paste-into-your-coding-agent block (architecture §9): the steps in order,
 * each marked as the agent's or a stop point for a person; the exact values
 * the guide states (callback URI, scopes); and the limits on what an agent
 * may do. Values keep their evidence tags.
 */
export function agentBlock(g: Guide, guideUrl: string, md: string): string {
  const s = g.sections;
  const out: string[] = [];
  out.push(`# ${g.resolved.product}: OAuth app setup (for a coding agent)`);
  out.push("");
  out.push(`Source: ${guideUrl} (every claim is evidence-tagged; full text with sources: ${md})`);
  out.push(`Tags: ${(Object.entries(TAG_LABEL) as [Tag, string][]).map(([t, l]) => `[${t}] ${l}`).join(", ")}.`);

  const values: string[] = [];
  if (s.composio.callbackUri)
    values.push(`- Callback (redirect) URI: ${s.composio.callbackUri.text} [${s.composio.callbackUri.tag}]`);
  for (const t of s.scopes.tiers) values.push(`- Scope \`${t.scope}\` (${t.tier}) [${t.claim.tag}]`);
  if (values.length) out.push("", "## Exact values", ...values);

  if (s.steps.length) {
    out.push("", "## Steps, in order");
    s.steps.forEach((step, i) => {
      const who = step.owner === "agent" ? "you can do this" : `STOP: ${HANDBACK[step.owner]} does this`;
      out.push(`${i + 1}. ${step.title} (${who})${step.officialLink ? ` ${step.officialLink}` : ""}`);
    });
  }

  out.push(
    "",
    "## Rules for the agent",
    "- Never sign in, accept terms, pay, submit for provider review, or click Allow on a consent screen: ask the developer.",
    "- Never print, log or commit client secrets; read them from the environment.",
    "- If a value above is tagged [?] or [I], confirm it in the provider's console before relying on it.",
  );
  return out.join("\n");
}
