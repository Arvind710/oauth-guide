/**
 * Reads the repository's own docs at build time for the "How this was built"
 * page (architecture §15), so the page cannot drift from them: sections by
 * heading, pipe tables, and the hands-on findings with their screenshots.
 * Only the Markdown these docs use is supported.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export { REPO_URL } from "@/lib/site";
import { REPO_URL } from "@/lib/site";
const DOCS = path.join(process.cwd(), "docs");

export const readDoc = (rel: string) => readFileSync(path.join(DOCS, rel), "utf8");

/** The text under a heading (any level, matched by prefix), up to the next heading of the same or higher level. */
export function section(md: string, heading: string): string {
  const lines = md.split("\n");
  const start = lines.findIndex((l) => /^#{1,6} /.test(l) && l.replace(/^#+ /, "").startsWith(heading));
  if (start < 0) throw new Error(`No heading "${heading}"`);
  const level = /^#+/.exec(lines[start])![0].length;
  const end = lines.findIndex((l, i) => i > start && /^#{1,6} /.test(l) && /^#+/.exec(l)![0].length <= level);
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n");
}

export interface Table {
  head: string[];
  rows: string[][];
}

/** Splits a pipe-table row, keeping escaped pipes (\|) inside cells. */
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));

/** Every pipe table in the text, in order. */
export function tables(md: string): Table[] {
  const out: Table[] = [];
  const lines = md.split("\n");
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i].trim().startsWith("|") || !/^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) continue;
    const head = cells(lines[i]);
    const rows: string[][] = [];
    let j = i + 2;
    for (; j < lines.length && lines[j].trim().startsWith("|"); j++) rows.push(cells(lines[j]));
    out.push({ head, rows });
    i = j;
  }
  return out;
}

/** The first paragraph after a bold lead-in such as "**Reading VS-4.**", without the lead-in. */
export function paragraph(md: string, lead: string): string {
  const p = md.split(/\n\s*\n/).find((x) => x.trim().startsWith(`**${lead}`));
  if (!p) throw new Error(`No paragraph "${lead}"`);
  return p.trim().replace(/^\*\*[^*]+\*\*\s*/, "");
}

export interface HandsOnFinding {
  id: string;
  title: string;
  body: string;
  image: string | null;
  provider: string;
  log: string;
}

const PROVIDERS: [string, string][] = [
  ["google.md", "Google"],
  ["github.md", "GitHub"],
  ["notion.md", "Notion"],
  ["microsoft.md", "Microsoft"],
];

/** Findings from docs/evidence/hands-on/*.md: `<a id="x"></a>**ID · Title.** body` then `![…](../screenshots/x.png)`. */
export function handsOnFindings(): HandsOnFinding[] {
  const shots = new Set(readdirSync(path.join(DOCS, "evidence", "screenshots")));
  return PROVIDERS.flatMap(([file, provider]) => {
    const md = readDoc(path.join("evidence", "hands-on", file));
    return [...md.matchAll(/<a id="([a-z0-9]+)"><\/a>\*\*([A-Z]+\d+) · (.+?)\*\*\s*(.*)/g)].map((m) => {
      const [, anchor, id, title, rest] = m;
      return {
        id,
        title: title.replace(/[.:]$/, ""),
        body: rest.trim(),
        image: shots.has(`${anchor}.png`) ? `${anchor}.png` : null,
        provider,
        log: `${REPO_URL}/blob/main/docs/evidence/hands-on/${file}#${anchor}`,
      };
    });
  });
}

/** PNG width and height from the IHDR chunk, so images reserve their space (no layout shift). */
export function pngSize(file: string): { width: number; height: number } {
  const b = readFileSync(path.join(DOCS, "evidence", "screenshots", file));
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

/** A link in a doc, made absolute: repo-relative doc links go to GitHub; anchors and URLs stay. */
export function resolveLink(href: string, fromDoc: string): string {
  if (/^(https?:|mailto:)/.test(href)) return href;
  if (href.startsWith("#")) return `${REPO_URL}/blob/main/docs/${fromDoc}${href}`;
  const base = path.posix.dirname(`docs/${fromDoc}`);
  return `${REPO_URL}/blob/main/${path.posix.normalize(path.posix.join(base, href))}`;
}
