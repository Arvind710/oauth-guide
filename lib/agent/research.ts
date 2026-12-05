import type { Inputs } from "@/lib/schema/guide";
import { normaliseUrl } from "@/lib/rules/invariants";
import { extractJson, seenUrls, textOf, toolErrors, type ModelClient, type ModelResult } from "./anthropic";
import { RESEARCH_SYSTEM, researchUser } from "./prompts/research";
import { baseDomain, hostOf, isOnDomains } from "./resolve";
import { ResearchOutput, type EvidenceNote, type ResolveOutput } from "./types";

export interface ResearchResult {
  notes: EvidenceNote[];
  gaps: { topic: string; howToFindOut: string }[];
  /** Notes dropped because their URL never appeared in a tool result (INV-4). */
  dropped: number;
  toolErrors: string[];
  seen: { url: string; title?: string }[];
  result: ModelResult;
}

/** P2 research: evidence notes from official docs first, then reported sources (A12). */
export async function research(model: ModelClient, r: ResolveOutput, inputs: Inputs): Promise<ResearchResult> {
  const result = await model.call({
    key: "research",
    stage: "research",
    system: RESEARCH_SYSTEM,
    messages: [{ role: "user", content: researchUser({ ...r, ...inputs }) }],
    tools: [
      { type: "web_search_20260318", name: "web_search", max_uses: 8 },
      { type: "web_fetch_20260318", name: "web_fetch", max_uses: 10 },
    ],
  });
  const parsed = ResearchOutput.safeParse(extractJson(textOf(result.final.content)));
  if (!parsed.success) throw new Error("Could not read the research notes.");
  const seen = seenUrls(result.responses);
  const { notes, dropped } = acceptNotes(parsed.data, seen, r);
  return { notes, gaps: parsed.data.gaps, dropped, toolErrors: toolErrors(result.responses), seen, result };
}

/**
 * Keep notes whose URL appeared in this run's tool results, and set `kind`
 * from the domain rather than trusting the model: official only on the
 * provider's own domains.
 */
export function acceptNotes(
  out: ResearchOutput,
  seen: { url: string; title?: string }[],
  r: Pick<ResolveOutput, "officialDomains" | "devDocsUrl">,
): { notes: EvidenceNote[]; dropped: number } {
  const seenSet = new Set(seen.map((s) => normaliseUrl(s.url)));
  const official = [...r.officialDomains, baseDomain(hostOf(r.devDocsUrl))].filter(Boolean);
  const notes: EvidenceNote[] = [];
  let dropped = 0;
  for (const n of out.notes) {
    if (!seenSet.has(normaliseUrl(n.url)) || !n.quote.trim()) {
      dropped++;
      continue;
    }
    notes.push({
      id: `n${notes.length + 1}`,
      kind: isOnDomains(n.url, official) ? "official" : "reported",
      topic: n.topic,
      fact: n.fact,
      url: n.url,
      title: n.title || hostOf(n.url),
      quote: n.quote.slice(0, 300),
    });
  }
  return { notes, dropped };
}
