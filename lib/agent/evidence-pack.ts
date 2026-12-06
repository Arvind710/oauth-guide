import { readFile } from "node:fs/promises";
import path from "node:path";
import { ProviderPath, providerPathRef } from "@/lib/schema/provider-path";
import type { EvidenceNote } from "./types";

/**
 * Library inputs (A6): an app's evidence pack (data/evidence-packs/{slug}.md)
 * and its provider path (data/providers/{provider}.json), turned into
 * `hands_on` notes for the pipeline. Every note links to a finding's anchor in
 * docs/evidence/hands-on/, so each T claim cites a log section.
 */
export const REPO_BLOB = "https://github.com/Arvind710/oauth-guide/blob/main";
const DATA = path.join(process.cwd(), "data");

export interface EvidencePack {
  slug: string;
  product: string;
  provider?: string;
  log?: string;
  tested: string;
  rows: { id: string; topic: string; fact: string; screen: string }[];
}

/** Parse a pack: header fields as `Key: value` lines, then a | ID | Topic | Fact | On-screen text | table. */
export function parseEvidencePack(slug: string, text: string): EvidencePack {
  const field = (name: string) => text.match(new RegExp(`^${name}:\\s*(.+)$`, "mi"))?.[1].trim();
  const rows = text
    .split("\n")
    .filter((l) => /^\|\s*[A-Z]{1,2}\d+\s*\|/.test(l))
    .map((l) => {
      const cells = l
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim());
      if (cells.length !== 4) throw new Error(`${slug} pack: a row needs 4 cells: ${l}`);
      const [id, topic, fact, screen] = cells;
      return { id, topic, fact, screen: screen.replace(/^"|"$/g, "") };
    });
  const product = field("Product");
  const tested = field("Tested");
  if (!product || !tested) throw new Error(`${slug} pack: Product and Tested are required.`);
  return { slug, product, tested, provider: field("Provider path"), log: field("Log"), rows };
}

const observed = (fact: string, screen: string) =>
  `Observed first-hand: ${fact}${screen ? ` On screen: "${screen}"` : ""}`;

export function packNotes(pack: EvidencePack): EvidenceNote[] {
  if (!pack.log) return [];
  return pack.rows.map((r) => ({
    id: `h-${r.id.toLowerCase()}`,
    kind: "hands_on" as const,
    topic: r.topic,
    fact: r.fact,
    url: `${REPO_BLOB}/${pack.log}#${r.id.toLowerCase()}`,
    title: `Hands-on test ${r.id} (${pack.tested})`,
    // The observation is the evidence; the on-screen text is appended verbatim.
    quote: observed(r.fact, r.screen),
  }));
}

/** Provider-path claims as notes: T claims become hands_on, others official. */
export function providerNotes(p: ProviderPath): EvidenceNote[] {
  return p.claims.flatMap((c) =>
    c.sources.slice(0, 1).map((src) => ({
      id: `pp-${c.id}`,
      kind: c.tag === "T" ? ("hands_on" as const) : ("official" as const),
      topic: "provider_wide",
      fact: c.text,
      url: src.url,
      title: src.title,
      quote: c.tag === "T" ? observed(c.text, src.quote) : src.quote || c.text,
    })),
  );
}

export async function loadProviderPath(provider: string, dir = DATA): Promise<ProviderPath | null> {
  const raw = await readFile(path.join(dir, "providers", `${provider}.json`), "utf8").catch(() => null);
  return raw ? ProviderPath.parse(JSON.parse(raw)) : null;
}

/** Everything a library run needs for one app, or null when it has no pack. */
export async function libraryInputs(
  slug: string,
  dir = DATA,
): Promise<{ pack: EvidencePack; notes: EvidenceNote[]; providerPathRef?: string } | null> {
  const raw = await readFile(path.join(dir, "evidence-packs", `${slug}.md`), "utf8").catch(() => null);
  if (!raw) return null;
  const pack = parseEvidencePack(slug, raw);
  const provider = pack.provider ? await loadProviderPath(pack.provider, dir) : null;
  if (pack.provider && !provider) throw new Error(`${slug} pack: provider path "${pack.provider}" not found.`);
  return {
    pack,
    notes: [...(provider ? providerNotes(provider) : []), ...packNotes(pack)],
    ...(provider ? { providerPathRef: providerPathRef(provider) } : {}),
  };
}
