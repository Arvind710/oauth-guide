import type { GuideSummary } from "@/lib/guides";

const SOURCE_NOTE: Record<GuideSummary["source"], string> = {
  library: "reviewed",
  live: "generated",
  sample: "sample, not yet reviewed",
};

/** llms.txt (llmstxt.org): H1, summary blockquote, then a list of Markdown guide links. */
export function renderLlmsTxt(guides: GuideSummary[], base: string): string {
  const lines = [
    "# oauth-guide",
    "",
    "> Evidence-tagged guides to getting a provider OAuth app approved: whether review applies, how long it takes, what it costs and what blocks it, by audience (testing, private, public). Every claim carries a tag ([T] tested, [T-probe] automated check, [S] official source, [R] reported, [I] inferred, [?] unverified) and its sources.",
    "",
    "Each guide is available as Markdown at /guides/{slug}.md. Slugs match Composio toolkit slugs.",
    "",
    "## Guides",
    "",
    ...guides.map(
      (g) =>
        `- [${g.product}](${base}/guides/${g.slug}.md): ${g.provider} OAuth app path (${SOURCE_NOTE[g.source]}, generated ${g.generatedAt.slice(0, 10)})`,
    ),
  ];
  if (guides.length === 0) lines.push("- No guides yet.");
  return lines.join("\n") + "\n";
}
