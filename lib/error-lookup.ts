import { errorIndexEntries } from "@/lib/agent/derive";
import { fileGuides, loadGuideVersion } from "@/lib/guides";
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

export async function lookupError(query: string, s: Store): Promise<ErrorHit[]> {
  const files = await fileGuides();
  const corpus: CorpusItem[] = files.flatMap(({ guide }) =>
    errorIndexEntries(guide).map((e) => ({ error: e.error, ...e.ref })),
  );
  try {
    for (const raw of await s.smembers(keys.errorCorpus)) {
      const item = JSON.parse(raw) as CorpusItem;
      if (!files.some((f) => f.guide.slug === item.slug)) corpus.push(item);
    }
  } catch {
    // storage down: file guides only
  }

  const matches = matchError(
    query,
    corpus.map((item) => ({ error: item.error, item })),
  );
  const hits: ErrorHit[] = [];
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
    if (hits.length >= MAX_HITS) break;
  }
  return hits;
}
