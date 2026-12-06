/**
 * Timeline metrics for generated guides (A37): steps, claims cited, how many
 * step times come from a source, and invented numbers: quantities in a step's
 * own text (why, actions, time basis) that no claim in the guide states.
 * Usage: pnpm tsx scripts/timeline-metrics.ts docs/eval-results/guides/<run>
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { collectClaims } from "@/lib/rules/claims";
import { findQuantities, numbersIn } from "@/lib/rules/quantities";
import { Guide } from "@/lib/schema/guide";
import { LabGuide } from "@/lib/schema/guide-v2";

const dir = process.argv[2];
const rows: string[] = [
  "| App | Steps | Claims cited | Times from a source | Code | Invented numbers |",
  "|---|---|---|---|---|---|",
];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const g = Guide.parse(JSON.parse(readFileSync(path.join(dir, f), "utf8")));
  const t = g.timeline ? LabGuide.parse(g.timeline) : null;
  if (!t) {
    rows.push(`| ${g.resolved.product} | none (${g.pattern}) | | | | |`);
    continue;
  }
  const steps = t.phases.flatMap((p) => p.steps);
  const known = new Set(
    collectClaims(g).flatMap(({ claim }) =>
      [claim.text, claim.basis ?? "", ...claim.sources.map((s) => s.quote)].flatMap((x) => numbersIn(x)),
    ),
  );
  const invented: string[] = [];
  for (const s of steps)
    for (const text of [s.why, s.time.basis, ...s.actions.flatMap((a) => [a.do, a.where ?? "", a.expect ?? ""])])
      for (const q of findQuantities(text ?? ""))
        if (!numbersIn(q).every((n) => known.has(n))) invented.push(`${s.id}: "${q}"`);
  const sourced = steps.filter((s) => s.time.basis.startsWith("From the source")).length;
  const code = t.oauth ? (t.oauth.firstCall ? "yes" : "yes, no first call") : "left out";
  rows.push(
    `| ${g.resolved.product} | ${steps.length} | ${steps.reduce((n, s) => n + s.claims.length, 0)} | ${sourced} of ${steps.length} | ${code} | ${invented.length ? invented.join("; ") : "0"} |`,
  );
}
console.log(rows.join("\n"));
