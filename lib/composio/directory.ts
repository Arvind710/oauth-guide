/**
 * Parse Composio's managed-auth directory, served as Markdown at
 * docs.composio.dev/toolkits/managed-auth.md (A11). Two tables follow the
 * headings "Composio-managed OAuth available (N)" and "Bring your own OAuth
 * app (N)"; each row is `| [Name](/toolkits/{slug}.md) | `SLUG` |`.
 */
export const DIRECTORY_URL = "https://docs.composio.dev/toolkits/managed-auth";
export const DIRECTORY_MD = `${DIRECTORY_URL}.md`;

export interface ParsedDirectory {
  managedCount: number;
  byoCount: number;
  toolkits: Record<string, { name: string; managed: boolean }>;
}

export function parseDirectory(md: string): ParsedDirectory {
  const toolkits: ParsedDirectory["toolkits"] = {};
  const counts = { managed: -1, byo: -1 };
  let section: "managed" | "byo" | null = null;
  for (const line of md.split("\n")) {
    const h = line.match(/^##\s+(.+?)\s*\((\d+)\)\s*$/);
    if (h) {
      section = /managed/i.test(h[1]) ? "managed" : /bring your own/i.test(h[1]) ? "byo" : null;
      if (section) counts[section] = Number(h[2]);
      continue;
    }
    if (line.startsWith("## ")) section = null;
    const row = line.match(/^\|\s*\[([^\]]+)\]\(\/toolkits\/([a-z0-9_]+)\.md\)\s*\|/);
    if (section && row) {
      const [, name, slug] = row;
      if (toolkits[slug]) throw new Error(`Toolkit listed twice: ${slug}`);
      toolkits[slug] = { name, managed: section === "managed" };
    }
  }
  const listed = Object.values(toolkits);
  const managed = listed.filter((t) => t.managed).length;
  if (counts.managed < 0 || counts.byo < 0) throw new Error("Directory headings not found; the page layout changed.");
  if (managed !== counts.managed || listed.length - managed !== counts.byo)
    throw new Error(
      `Row counts (${managed} managed, ${listed.length - managed} BYO) do not match headings (${counts.managed}, ${counts.byo}).`,
    );
  return { managedCount: counts.managed, byoCount: counts.byo, toolkits };
}

/** Library toolkits whose pages are re-read for the callback they document (Q2). */
export const LIBRARY_TOOLKITS = ["gmail", "github", "notion", "outlook", "shopify"] as const;

export const toolkitPageMd = (slug: string) => `https://docs.composio.dev/toolkits/${slug}.md`;

/** The Composio callback URIs a toolkit page tells you to register, in order of appearance. */
export function documentedCallbacks(md: string): string[] {
  const found =
    md.match(/https:\/\/backend\.composio\.dev\/api\/v[0-9.]+\/(?:auth-apps\/add|toolkits\/auth\/callback)/g) ?? [];
  return [...new Set(found)];
}
