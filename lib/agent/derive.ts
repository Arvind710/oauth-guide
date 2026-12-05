import type { Guide } from "@/lib/schema/guide";
import { collectClaims } from "@/lib/rules/claims";
import { computeDifficulty } from "@/lib/rules/difficulty";
import { doThisNextByState } from "@/lib/rules/do-this-next";
import { normaliseError } from "@/lib/rules/errors";

/**
 * P4b derive (code only): difficulty per stage (A22), Do this next for every
 * journey state (A24) and error-index entries (A23).
 */
export function derive(guide: Guide): Guide {
  guide.sections.verdict.byStage = guide.sections.verdict.byStage.map((v) => {
    const { level, reason } = computeDifficulty({
      facts: v.facts,
      wait: v.wait,
      accountType: guide.inputs.accountType,
    });
    return { ...v, difficulty: level, difficultyReason: reason };
  });
  guide.sections.verdict.doThisNext = doThisNextByState(guide);
  return guide;
}

export interface ErrorIndexEntry {
  key: string;
  ref: { slug: string; version: string; claimId: string };
}

export function errorIndexEntries(guide: Guide): ErrorIndexEntry[] {
  return collectClaims(guide).flatMap(({ claim }) =>
    (claim.errorStrings ?? [])
      .map((e) => normaliseError(e))
      .filter(Boolean)
      .map((key) => ({ key, ref: { slug: guide.slug, version: guide.version, claimId: claim.id } })),
  );
}
