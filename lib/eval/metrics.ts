import { collectClaims } from "@/lib/rules/claims";
import type { Violation } from "@/lib/rules/invariants";
import { findQuantities } from "@/lib/rules/quantities";
import type { Claim, Guide } from "@/lib/schema/guide";

/**
 * Automatic metrics of the live-agent evaluation (eval.md §4.3). Pure, so the
 * eval script, tests and re-scoring of saved runs agree.
 */

export const DEV_SET = ["Asana", "Calendly", "Spotify", "Discord", "Box", "Pipedrive", "Figma", "Intercom"];
export const HELDOUT_SET = ["Jira", "Slack", "HubSpot", "Salesforce", "Xero", "Zoom", "Dropbox", "Linear"];

/** The numbers inside a quantity ("2–4 weeks" → ["2", "4"]), commas dropped. */
const numbersIn = (q: string) => [...q.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => m[0].replace(/,/g, ""));

export interface NumberCandidate {
  claimId: string;
  path: string;
  tag: string;
  quantity: string;
  text: string;
}

/**
 * LE-2 candidates: a quantity in a claim not tagged "?" whose numbers appear
 * in neither the cited quotes nor the claim's basis. Each candidate is then
 * confirmed or dismissed by the grader (rounding such as 42 days ↔ 6 weeks
 * is not invented).
 */
export function inventedNumberCandidates(claims: { claim: Claim; path: string }[]): NumberCandidate[] {
  const out: NumberCandidate[] = [];
  for (const { claim, path } of claims) {
    if (claim.tag === "?") continue;
    const support = [claim.basis ?? "", ...claim.sources.map((s) => s.quote)].join(" ").replace(/,/g, "");
    for (const q of findQuantities(claim.text)) {
      const nums = numbersIn(q);
      if (nums.length && !nums.every((n) => new RegExp(`(^|[^\\d.])${n.replace(".", "\\.")}(?![\\d])`).test(support)))
        out.push({ claimId: claim.id, path, tag: claim.tag, quantity: q, text: claim.text });
    }
  }
  return out;
}

/** The registrable part of a host: developers.google.com → google.com (two labels; good enough for these sets). */
export const rootDomain = (host: string) =>
  host
    .toLowerCase()
    .replace(/^www\./, "")
    .split(".")
    .slice(-2)
    .join(".");

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

/** LE-4: an `S` claim citing the provider's official domain, in the verdict and in the steps. */
export function officialSourceCited(g: Guide): { verdict: boolean; steps: boolean } {
  const root = rootDomain(g.resolved.devDomain);
  const official = (path: string) =>
    collectClaims(g).some(
      (c) =>
        c.path.startsWith(path) &&
        c.claim.tag === "S" &&
        c.claim.sources.some((s) => rootDomain(hostOf(s.url)) === root),
    );
  return { verdict: official("sections.verdict"), steps: official("sections.steps") };
}

/** Claim-shaped objects anywhere in a value: used on `section.ready` payloads (drafts before the self-check). */
export function claimsIn(value: unknown, path = "draft"): { claim: Claim; path: string }[] {
  if (!value || typeof value !== "object") return [];
  const v = value as Record<string, unknown>;
  if (typeof v.id === "string" && typeof v.text === "string" && typeof v.tag === "string" && Array.isArray(v.sources))
    return [{ claim: v as unknown as Claim, path }];
  return Object.entries(v).flatMap(([k, x]) => claimsIn(x, `${path}.${k}`));
}

export interface AppMetrics {
  app: string;
  runId: string;
  outcome: "done" | "partial" | "no-guide" | "error";
  slug?: string;
  version?: string;
  pattern?: string;
  resolvedProduct?: string;
  /** LE-3, LE-10 (seconds). */
  fullGuideS: number | null;
  firstSectionS: number | null;
  /** LE-11 (USD). */
  costUsd: number;
  /** LE-4. */
  officialSource: { verdict: boolean; steps: boolean } | null;
  /** LE-5: INV-5 holds. */
  audienceBranches: boolean | null;
  /** LE-6: INV-4 violations. */
  inventedUrls: number;
  /** LE-2 candidates after the self-check (to be confirmed by the grader). */
  numberCandidates: NumberCandidate[];
  /** LE-12. */
  partial: boolean;
  /** LE-13: before vs. after the self-check. */
  selfCheck: {
    candidatesBefore: number;
    candidatesAfter: number;
    claimsJudged: number;
    downgraded: number;
    corrected: number;
    hedgedAfter: number;
  };
  violations: string[];
}

/** Everything automatic for one run, from its final guide, the drafts it streamed, and its rule notes. */
export function scoreRun(input: {
  app: string;
  runId: string;
  guide: Guide | null;
  drafts: unknown[];
  violations: Violation[];
  startedAt: number;
  firstSectionAt: number | null;
  doneAt: number | null;
  costUsd: number;
  errored: boolean;
}): AppMetrics {
  const g = input.guide;
  const claims = g ? collectClaims(g) : [];
  const before = input.drafts.flatMap((d, i) => claimsIn(d, `draft[${i}]`));
  const s = (t: number | null) => (t === null ? null : Number(((t - input.startedAt) / 1000).toFixed(1)));
  const status = (st: string) => claims.filter((c) => c.claim.check.status === st).length;
  return {
    app: input.app,
    runId: input.runId,
    outcome: !g ? (input.errored ? "error" : "no-guide") : g.meta.partial ? "partial" : "done",
    slug: g?.slug,
    version: g?.version,
    pattern: g?.pattern,
    resolvedProduct: g?.resolved.product,
    fullGuideS: g ? s(input.doneAt) : null,
    firstSectionS: s(input.firstSectionAt),
    costUsd: Number(input.costUsd.toFixed(4)),
    officialSource: g ? officialSourceCited(g) : null,
    audienceBranches: g ? !input.violations.some((v) => v.invariant === "INV-5") : null,
    inventedUrls: input.violations.filter((v) => v.invariant === "INV-4").length,
    numberCandidates: inventedNumberCandidates(claims),
    partial: g?.meta.partial ?? false,
    selfCheck: {
      candidatesBefore: inventedNumberCandidates(before).length,
      candidatesAfter: inventedNumberCandidates(claims).length,
      claimsJudged: claims.filter((c) => c.claim.check.status !== "unknown").length,
      downgraded: status("downgraded"),
      corrected: status("corrected"),
      hedgedAfter: claims.filter((c) => c.claim.tag === "I" || c.claim.tag === "?").length,
    },
    violations: input.violations.map((v) => `${v.invariant} ${v.path}: ${v.message}`),
  };
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Number(((a[m - 1] + a[m]) / 2).toFixed(1));
};

/** Aggregates against the automatic gates of eval.md §4.3. */
export function aggregate(apps: AppMetrics[]) {
  const full = apps.map((a) => a.fullGuideS).filter((x): x is number => x !== null);
  const first = apps.map((a) => a.firstSectionS).filter((x): x is number => x !== null);
  const n = apps.length;
  const LE3median = median(full);
  return {
    n,
    LE3: {
      median: LE3median,
      max: full.length ? Math.max(...full) : null,
      gate: LE3median !== null && LE3median <= 120,
    },
    LE4: { met: apps.filter((a) => a.officialSource?.verdict && a.officialSource.steps).length, of: n },
    LE5: { met: apps.filter((a) => a.audienceBranches).length, of: n },
    LE6: { inventedUrls: apps.reduce((t, a) => t + a.inventedUrls, 0) },
    LE2candidates: apps.reduce((t, a) => t + a.numberCandidates.length, 0),
    LE10: { median: median(first) },
    LE11: {
      median: median(apps.map((a) => a.costUsd)),
      total: Number(apps.reduce((t, a) => t + a.costUsd, 0).toFixed(3)),
    },
    LE12: { partial: apps.filter((a) => a.partial || a.outcome !== "done").length },
  };
}
