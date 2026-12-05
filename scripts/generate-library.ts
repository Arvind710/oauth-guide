/**
 * Draft library guides (A6): run the pipeline for each library app with its
 * evidence pack and provider path as hands-on notes, and write the result to
 * data/library/drafts/{slug}.json (gitignored) for human review.
 *
 * Usage: pnpm generate-library [slug ...] [--dry]
 *   --dry  print the hands-on notes each app would get; no API calls.
 * Spend is written to the local ledger; the budget guard runs first.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import { anthropicClient } from "@/lib/agent/anthropic";
import { libraryInputs } from "@/lib/agent/evidence-pack";
import { safeGet } from "@/lib/agent/probes";
import { startRun } from "@/lib/agent/run";
import { LIBRARY_TOOLKITS } from "@/lib/composio/directory";
import { toolkitStatus } from "@/lib/composio/snapshot";
import { checkInvariants, formatViolations } from "@/lib/rules/invariants";
import { MemoryStore } from "@/lib/store/memory";

/** Any repo path: resolveConfig finds the repo's Prettier config from it. */
const ROOT_FILE = `${process.cwd()}/package.json`;

const DRAFTS = path.join(process.cwd(), "data", "library", "drafts");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const slugs = args.filter((a) => !a.startsWith("--"));
const targets = slugs.length > 0 ? slugs : [...LIBRARY_TOOLKITS];

async function draft(slug: string) {
  const lib = await libraryInputs(slug);
  const name = toolkitStatus(slug).name ?? slug;
  const product = lib?.pack.product ?? name;
  console.log(
    `\n== ${slug} (${product}): ${lib ? `${lib.notes.length} hands-on notes` : "no evidence pack, no first-hand evidence"}` +
      (lib?.providerPathRef ? `, provider path ${lib.providerPathRef}` : ""),
  );
  if (dry) {
    lib?.notes.forEach((n) => console.log(`  [${n.id}] ${n.fact.slice(0, 110)}`));
    return;
  }
  const t0 = Date.now();
  const { done } = await startRun(
    {
      query: product,
      inputs: {},
      regenerate: true,
      ...(lib ? { library: { notes: lib.notes, providerPathRef: lib.providerPathRef } } : {}),
    },
    {
      model: anthropicClient(),
      probeGet: safeGet,
      store: new MemoryStore(),
      milestone: "M5",
      purpose: `library draft ${slug}`,
      log: () => {},
      onEvent: (e) => {
        if (e.type === "activity") console.log(`  ${e.stage}: ${e.message}`);
        if (e.type === "run.error") console.log(`  run.error ${e.code}: ${e.message}`);
      },
    },
  );
  const outcome = await done;
  if (!outcome.guide) throw new Error(`${slug}: no guide produced.`);
  // Library guides use the toolkit slug and are marked library; reviewedBy is set only after the human spot-check.
  const guide = { ...outcome.guide, slug, origin: "library" as const };
  const v = checkInvariants(guide);
  const t = JSON.stringify(guide).match(/"tag":"T"/g)?.length ?? 0;
  console.log(
    `  ${((Date.now() - t0) / 1000).toFixed(0)} s · ${t} T claims · ${v.length === 0 ? "invariants pass" : `${v.length} invariant notes:\n${formatViolations(v)}`}`,
  );
  await mkdir(DRAFTS, { recursive: true });
  const file = path.join(DRAFTS, `${slug}.json`);
  await writeFile(file, await format(JSON.stringify(guide), { ...(await resolveConfig(ROOT_FILE)), parser: "json" }));
  console.log(`  wrote ${path.relative(process.cwd(), file)}`);
}

async function main() {
  if (!dry && !process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set (expected in .env.local).");
  const unknown = targets.filter((s) => !(LIBRARY_TOOLKITS as readonly string[]).includes(s));
  if (unknown.length) throw new Error(`Not library apps: ${unknown.join(", ")}`);
  for (const slug of targets) await draft(slug);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
