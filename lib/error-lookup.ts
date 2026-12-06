import { errorIndexEntries } from "@/lib/agent/derive";
import { fileGuides, loadGuideVersion } from "@/lib/guides";
import { matchPitfall } from "@/lib/lab/help";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { collectClaims } from "@/lib/rules/claims";
import { matchError } from "@/lib/rules/errors";
import type { Guide } from "@/lib/schema/guide";
import type { Store } from "@/lib/store";
import { keys } from "@/lib/store/keys";

/**
 * Error lookup (A23): a pasted provider error → the guide claims that name it,
 * with the recovery steps. Corpus = file guides (library, samples) + the live
 * index written at P5. Exact normalised match first, then overlap matching.
 */
export interface ErrorHit {
  slug: string;
  version: string;
  claimId: string;
  product: string;
  error: string;
  explanation: string;
  recovery: string[];
  /** Fragment on the guide page (the claim's anchor). */
  href: string;
  exact: boolean;
  score: number;
}

interface CorpusItem {
  error: string;
  slug: string;
  version: string;
  claimId: string;
}

export const MAX_HITS = 5;

function explain(guide: Guide, claimId: string): { explanation: string; recovery: string[] } | null {
  const blocker = guide.sections.blockers.find((b) => b.cause.id === claimId);
  if (blocker)
    return { explanation: `${blocker.title}: ${blocker.cause.text}`, recovery: blocker.recovery.map((c) => c.text) };
  const located = collectClaims(guide).find((l) => l.claim.id === claimId);
  return located ? { explanation: located.claim.text, recovery: [] } : null;
}

/** Known problems in timeline guides, linked to the step that explains them. */
function timelineHits(query: string): ErrorHit[] {
  return labSlugs().flatMap((slug) => {
    const g = loadLabGuide(slug)!;
    return matchPitfall(query, g, null, undefined, MAX_HITS).map((h) => ({
      slug,
      version: g.lastReviewed,
      claimId: h.claimIds[0] ?? "",
      product: g.product,
      error: h.error ?? h.what,
      explanation: `${h.stepTitle}: ${h.what}`,
      recovery: [h.fix],
      href: `/guides/${slug}#step-${h.stepId}`,
      exact: h.exact,
      score: Number(h.score.toFixed(2)),
    }));
  });
}

export async function lookupError(query: string, s: Store): Promise<ErrorHit[]> {
  // A slug with a timeline guide answers from its steps; its older v1 guide is left out.
  const timeline = new Set(labSlugs());
  const files = (await fileGuides()).filter((f) => !timeline.has(f.guide.slug));
  const corpus: CorpusItem[] = files.flatMap(({ guide }) =>
    errorIndexEntries(guide).map((e) => ({ error: e.error, ...e.ref })),
  );
  try {
    for (const raw of await s.smembers(keys.errorCorpus)) {
      const item = JSON.parse(raw) as CorpusItem;
      if (!files.some((f) => f.guide.slug === item.slug) && !timeline.has(item.slug)) corpus.push(item);
    }
  } catch {
    // storage down: file guides only
  }

  const matches = matchError(
    query,
    corpus.map((item) => ({ error: item.error, item })),
  );
  const hits: ErrorHit[] = timelineHits(query);
  const seen = new Set<string>();
  for (const m of matches) {
    const key = `${m.item.slug}#${m.item.claimId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const file = files.find((f) => f.guide.slug === m.item.slug && f.guide.version === m.item.version);
    const guide = file?.guide ?? (await loadGuideVersion(m.item.slug, m.item.version, s))?.guide;
    const detail = guide && explain(guide, m.item.claimId);
    if (!guide || !detail) continue;
    hits.push({
      ...m.item,
      product: guide.resolved.product,
      ...detail,
      href: `/guides/${guide.slug}/v/${guide.version}#claim-${m.item.claimId}`,
      exact: m.exact,
      score: Number(m.score.toFixed(2)),
    });
    if (hits.length >= MAX_HITS * 2) break;
  }
  return hits.sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score).slice(0, MAX_HITS);
}
