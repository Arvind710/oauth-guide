/**
 * Library health (M8, eval.md §11): claims not checked for more than 90 days,
 * and the share of Composio's bring-your-own (BYO) OAuth toolkits that have a
 * fresh library guide. Writes a Markdown report for the weekly health job.
 * Usage: pnpm check-staleness [--today 2027-03-10] [--out report.md]   (exit 0 always; the report says what is stale)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { collectClaims } from "@/lib/rules/claims";
import { type Claim, Guide } from "@/lib/schema/guide";
import { LabGuide } from "@/lib/schema/guide-v2";

/** A v1 guide, or the claims of a timeline guide. */
type Checked = Guide | Claim[];
const claimsOf = (g: Checked): Claim[] => (Array.isArray(g) ? g : collectClaims(g).map((c) => c.claim));

export const STALE_AFTER_DAYS = 90;
const LIBRARY = ["gmail", "github", "notion", "outlook", "shopify"];

const daysBetween = (a: string, b: string) => Math.floor((Date.parse(b) - Date.parse(a)) / 86_400_000);

export interface StaleClaim {
  guide: string;
  claimId: string;
  lastChecked: string;
  ageDays: number;
}

export function staleClaims(guides: Record<string, Checked>, today: string): StaleClaim[] {
  return Object.entries(guides).flatMap(([slug, g]) =>
    claimsOf(g)
      .map((claim) => ({
        guide: slug,
        claimId: claim.id,
        lastChecked: claim.lastChecked,
        ageDays: daysBetween(claim.lastChecked, today),
      }))
      .filter((c) => c.ageDays > STALE_AFTER_DAYS),
  );
}

/** A guide is fresh when none of its claims is stale. */
export function byoCoverage(
  guides: Record<string, Checked>,
  toolkits: Record<string, { managed: boolean }>,
  today: string,
): { byo: number; fresh: number; share: number } {
  const byo = Object.entries(toolkits)
    .filter(([, t]) => !t.managed)
    .map(([k]) => k);
  const freshToolkits = new Set(
    Object.entries(guides)
      .filter(([slug, g]) => staleClaims({ [slug]: g }, today).length === 0)
      .map(([slug]) => slug), // library slugs are Composio toolkit slugs
  );
  const fresh = byo.filter((k) => freshToolkits.has(k)).length;
  return { byo: byo.length, fresh, share: byo.length ? fresh / byo.length : 0 };
}

if (process.argv[1]?.endsWith("check-staleness.ts")) {
  const args = process.argv.slice(2);
  const today = args.includes("--today") ? args[args.indexOf("--today") + 1] : new Date().toISOString().slice(0, 10);
  const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : undefined;
  const root = process.cwd();
  // A slug with a timeline guide is checked by its timeline claims (what the site shows).
  const read = (dir: string, s: string) => JSON.parse(readFileSync(path.join(root, "data", dir, `${s}.json`), "utf8"));
  const guides: Record<string, Checked> = Object.fromEntries(
    LIBRARY.map((s) => [
      s,
      existsSync(path.join(root, "data", "lab", `${s}.json`))
        ? LabGuide.parse(read("lab", s)).phases.flatMap((p) => p.steps.flatMap((st) => st.claims))
        : Guide.parse(read("library", s)),
    ]),
  );
  const snapshot = JSON.parse(readFileSync(path.join(root, "data", "composio-managed.json"), "utf8")) as {
    fetchedOn: string;
    toolkits: Record<string, { managed: boolean }>;
  };
  const stale = staleClaims(guides, today);
  const cov = byoCoverage(guides, snapshot.toolkits, today);
  const perGuide = LIBRARY.map((s) => `| ${s} | ${stale.filter((c) => c.guide === s).length} |`);
  const report = [
    `# Library health, ${today}`,
    "",
    `- Claims not checked for more than ${STALE_AFTER_DAYS} days: **${stale.length}**`,
    `- BYO OAuth toolkits with a fresh library guide: **${cov.fresh} of ${cov.byo}** (${(cov.share * 100).toFixed(1)} %); Composio snapshot from ${snapshot.fetchedOn}`,
    "",
    "| Guide | Stale claims |",
    "|---|---|",
    ...perGuide,
    "",
    ...(stale.length
      ? [
          "## Stale claims",
          "",
          ...stale.map((c) => `- ${c.guide} \`${c.claimId}\`: last checked ${c.lastChecked} (${c.ageDays} days)`),
          "",
        ]
      : []),
  ].join("\n");
  if (out) writeFileSync(out, `${report}\n`);
  console.log(report);
}
