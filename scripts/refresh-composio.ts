/**
 * Refresh data/composio-managed.json from Composio's managed-auth directory
 * (A11). No API key needed: the docs serve the directory as Markdown.
 * Usage: pnpm refresh-composio [--check]   (--check: exit 1 if the snapshot is out of date)
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import {
  DIRECTORY_MD,
  documentedCallbacks,
  LIBRARY_TOOLKITS,
  parseDirectory,
  toolkitPageMd,
} from "@/lib/composio/directory";

/** Any repo path: resolveConfig finds the repo's Prettier config from it. */
const ROOT_FILE = `${process.cwd()}/package.json`;

const FILE = path.join(process.cwd(), "data", "composio-managed.json");

async function main() {
  const res = await fetch(DIRECTORY_MD, { headers: { "user-agent": "oauth-guide-refresh/1.0" } });
  if (!res.ok) throw new Error(`${DIRECTORY_MD}: HTTP ${res.status}`);
  const parsed = parseDirectory(await res.text());
  const current = JSON.parse(await readFile(FILE, "utf8"));
  const before: Record<string, { managed: boolean }> = current.toolkits ?? {};
  const changes = Object.entries(parsed.toolkits).filter(([s, t]) => before[s]?.managed !== t.managed);
  const removed = Object.keys(before).filter((s) => !parsed.toolkits[s]);
  console.log(
    `${parsed.managedCount} managed, ${parsed.byoCount} bring-your-own; ${changes.length} added or changed, ${removed.length} removed.`,
  );
  if (process.argv.includes("--check")) {
    process.exitCode = changes.length + removed.length > 0 ? 1 : 0;
    return;
  }
  const toolkitPages: Record<string, { url: string; callbacks: string[] }> = {};
  for (const slug of LIBRARY_TOOLKITS) {
    const page = await fetch(toolkitPageMd(slug), { headers: { "user-agent": "oauth-guide-refresh/1.0" } });
    if (!page.ok) throw new Error(`${toolkitPageMd(slug)}: HTTP ${page.status}`);
    toolkitPages[slug] = {
      url: toolkitPageMd(slug).replace(/\.md$/, ""),
      callbacks: documentedCallbacks(await page.text()),
    };
    console.log(`${slug}: page documents ${toolkitPages[slug].callbacks.join(", ") || "no callback"}`);
  }
  const rest = { ...current };
  delete rest.temporary; // the M3 placeholder note
  const next = {
    ...rest,
    fetchedOn: new Date().toISOString().slice(0, 10),
    directory: { ...current.directory, managedCount: parsed.managedCount, byoCount: parsed.byoCount },
    toolkitPages,
    toolkits: Object.fromEntries(Object.entries(parsed.toolkits).sort(([a], [b]) => a.localeCompare(b))),
  };
  await writeFile(FILE, await format(JSON.stringify(next), { ...(await resolveConfig(ROOT_FILE)), parser: "json" }));
  console.log(`Wrote ${path.relative(process.cwd(), FILE)}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
