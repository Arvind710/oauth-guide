/**
 * Verification sample (eval.md §3.1): 10 claims per library guide, drawn by
 * stratum with a fixed seed so anyone can reproduce it.
 * Usage: pnpm sample-claims [--seed 20261205]  → docs/eval-results/verification-sample.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { collectClaims } from "@/lib/rules/claims";
import { Guide } from "@/lib/schema/guide";

export const SEED = 20261205;
export const LIBRARY = ["gmail", "github", "notion", "outlook", "shopify"];

export type Stratum = "path" | "time" | "cost" | "steps" | "usersSee" | "composio" | "blockers";
export const QUOTA: Record<Stratum, number> = {
  path: 2,
  time: 2,
  cost: 1,
  steps: 2,
  usersSee: 1,
  composio: 1,
  blockers: 1,
};
/** Where a stratum's shortfall goes (eval.md §3.1). */
const SHORTFALL: Stratum[] = ["steps", "path"];

/** The stratum of a claim from its location in the guide, or null if it isn't sampled. */
export function stratumOf(p: string): Stratum | null {
  if (/^sections\.verdict\.byStage\[\d+\]\.(reviewRequired|trigger|blockedWayOut)$/.test(p)) return "path";
  if (/^sections\.verdict\.byStage\[\d+\]\.(effort|wait)$/.test(p) || /\.estTime$/.test(p) || /\.leadTime$/.test(p))
    return "time";
  if (/^sections\.verdict\.byStage\[\d+\]\.cost$/.test(p) || p.startsWith("sections.afterApproval")) return "cost";
  if (/^sections\.steps\[\d+\]\.(claims|checklist)/.test(p)) return "steps";
  if (p.startsWith("sections.usersSee")) return "usersSee";
  if (p.startsWith("sections.composio") || p.startsWith("sections.needOwnApp")) return "composio";
  if (p.startsWith("sections.blockers")) return "blockers";
  return null;
}

/** mulberry32: small, seedable, reproducible across Node versions. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SampledClaim {
  n: number;
  guide: string;
  stratum: Stratum;
  path: string;
  id: string;
  tag: string;
  text: string;
  basis?: string;
  sources: { url: string; quote: string }[];
  checkStatus: string;
}

export function drawSample(guides: Record<string, Guide>, seed = SEED): SampledClaim[] {
  const out: SampledClaim[] = [];
  for (const slug of LIBRARY) {
    const random = rng(seed + LIBRARY.indexOf(slug));
    const byStratum = new Map<
      Stratum,
      { claim: Guide["sections"]["steps"][number]["claims"][number]; path: string }[]
    >();
    // Sorted by path so the draw doesn't depend on traversal order.
    for (const c of collectClaims(guides[slug]).sort((x, y) => x.path.localeCompare(y.path))) {
      const s = stratumOf(c.path);
      if (s) byStratum.set(s, [...(byStratum.get(s) ?? []), c]);
    }
    const quota = { ...QUOTA };
    for (const s of Object.keys(QUOTA) as Stratum[]) {
      const have = byStratum.get(s)?.length ?? 0;
      if (have < quota[s]) {
        const short = quota[s] - have;
        quota[s] = have;
        const to = SHORTFALL.find((t) => t !== s) ?? "steps";
        quota[to] += short;
      }
    }
    for (const s of Object.keys(QUOTA) as Stratum[]) {
      const pool = [...(byStratum.get(s) ?? [])];
      for (let k = 0; k < quota[s] && pool.length; k++) {
        const { claim, path: p } = pool.splice(Math.floor(random() * pool.length), 1)[0];
        out.push({
          n: out.length + 1,
          guide: slug,
          stratum: s,
          path: p,
          id: claim.id,
          tag: claim.tag,
          text: claim.text,
          ...(claim.basis ? { basis: claim.basis } : {}),
          sources: claim.sources.map((x) => ({ url: x.url, quote: x.quote })),
          checkStatus: claim.check.status,
        });
      }
    }
  }
  return out;
}

if (process.argv[1]?.endsWith("sample-claims.ts")) {
  const seedArg = process.argv.indexOf("--seed");
  const seed = seedArg > 0 ? Number(process.argv[seedArg + 1]) : SEED;
  const root = process.cwd();
  const guides = Object.fromEntries(
    LIBRARY.map((s) => [
      s,
      Guide.parse(JSON.parse(readFileSync(path.join(root, "data", "library", `${s}.json`), "utf8"))),
    ]),
  );
  const sample = drawSample(guides, seed);
  const file = path.join(root, "docs", "eval-results", "verification-sample.json");
  writeFileSync(file, `${JSON.stringify({ seed, drawnOn: new Date().toISOString().slice(0, 10), sample }, null, 1)}\n`);
  for (const c of sample) console.log(`${c.n}\t${c.guide}\t${c.stratum}\t${c.tag}\t${c.id}`);
}
