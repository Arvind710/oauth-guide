/**
 * Apply review corrections to a library draft (A6) and log each one.
 * Usage: pnpm review-library <slug> [--approve]
 *   Reads data/library/corrections/{slug}.json (committed), applies every
 *   correction to data/library/drafts/{slug}.json, refreshes the Composio
 *   claims from the current snapshot, and rewrites the slug's rows in
 *   docs/evidence/library-corrections.md.
 *   --approve: after the human spot-check, set meta.reviewedBy = "human" and
 *   write data/library/{slug}.json.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import { z } from "zod";
import { composioClaims, toolkitStatus } from "@/lib/composio/snapshot";
import { collectClaims } from "@/lib/rules/claims";
import { checkInvariants, formatViolations } from "@/lib/rules/invariants";
import { Claim, Guide } from "@/lib/schema/guide";

/** Any repo path: resolveConfig finds the repo's Prettier config from it. */
const ROOT_FILE = `${process.cwd()}/package.json`;

const ROOT = process.cwd();
const Correction = z.object({
  /** Claim ID in the draft. */
  claim: z.string(),
  set: Claim.pick({ text: true, tag: true, sources: true, basis: true }).partial().default({}),
  /** Add `claim` as a new claim in this list instead of editing an existing one. */
  addTo: z.enum(["composio.claims"]).optional(),
  new: Claim.optional(),
  /** Add an entry to evidence.unknowns instead of changing a claim (claim is then a label). */
  unknown: z.object({ topic: z.string(), howToFindOut: z.string() }).optional(),
  /** Sources added to the claim's existing ones. */
  addSources: Claim.shape.sources.optional(),
  /** The draft's claim before review, recorded on first apply so re-runs log the original. */
  was: z.string().optional(),
  reason: z.string(),
  evidence: z.string(),
  /** "citation": the claim was right but cited the wrong quote; "fact": the claim itself changed. */
  kind: z.enum(["citation", "fact", "wording"]),
});
const Corrections = z.array(Correction);

async function main() {
  const [slug] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const approve = process.argv.includes("--approve");
  if (!slug) throw new Error("Usage: pnpm review-library <slug> [--approve]");
  const draftFile = path.join(ROOT, "data", "library", "drafts", `${slug}.json`);
  const correctionsFile = path.join(ROOT, "data", "library", "corrections", `${slug}.json`);
  const guide = Guide.parse(JSON.parse(await readFile(draftFile, "utf8")));
  const list = Corrections.parse(JSON.parse(await readFile(correctionsFile, "utf8").catch(() => "[]")));
  const today = new Date().toISOString().slice(0, 10);
  const byId = new Map(collectClaims(guide).map((l) => [l.claim.id, l.claim]));

  // Composio claims always come from the current snapshot.
  const fresh = composioClaims(toolkitStatus(slug));
  for (const c of [fresh.needOwnApp, fresh.redirect]) {
    const old = byId.get(c.id);
    if (old) Object.assign(old, c);
  }
  guide.sections.composio.callbackUri = fresh.redirect;

  const rows: string[] = [];
  for (const [i, k] of list.entries()) {
    if (k.unknown) {
      const u = guide.sections.evidence.unknowns;
      if (!u.some((x) => x.topic === k.unknown!.topic)) u.unshift(k.unknown);
      const cell = (t: string) => t.replace(/\|/g, "\\|");
      rows.push(
        `| ${slug.toUpperCase()}-${i + 1} | ${slug} | unknowns | (missing) | ${cell(`${k.unknown.topic}: ${k.unknown.howToFindOut}`)} | ${cell(k.evidence)} | ${k.kind} |`,
      );
      continue;
    }
    if (k.addTo && k.new && !byId.has(k.claim)) {
      const added = { ...k.new, id: k.claim };
      guide.sections.composio.claims.push(added);
      byId.set(k.claim, added);
      k.was ??= "(missing)";
    }
    const c = byId.get(k.claim);
    if (!c) throw new Error(`${slug}: no claim "${k.claim}" in the draft.`);
    k.was ??= `[${c.tag}] ${c.text}`;
    const before = k.was;
    Object.assign(c, k.set);
    if (k.addSources) c.sources = [...c.sources, ...k.addSources];
    c.check = { status: k.kind === "citation" ? "confirmed" : "corrected", note: `Reviewed ${today}: ${k.reason}` };
    c.lastChecked = today;
    const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
    rows.push(
      `| ${slug.toUpperCase()}-${i + 1} | ${slug} | \`${k.claim}\` | ${cell(before)} | ${cell(`[${c.tag}] ${c.text}`)} | ${cell(k.evidence)} | ${k.kind} |`,
    );
  }

  await writeFile(
    correctionsFile,
    await format(JSON.stringify(list), { ...(await resolveConfig(ROOT_FILE)), parser: "json" }),
  );
  const v = checkInvariants(guide);
  if (v.length) console.log(`Invariant notes:\n${formatViolations(v)}`);
  await writeFile(
    draftFile,
    await format(JSON.stringify(guide), { ...(await resolveConfig(ROOT_FILE)), parser: "json" }),
  );

  const log = path.join(ROOT, "docs", "evidence", "library-corrections.md");
  const kept = (await readFile(log, "utf8")).split("\n").filter((l) => !l.startsWith(`| ${slug.toUpperCase()}-`));
  await writeFile(log, `${[...kept.filter((l, i) => i < kept.length - 1 || l !== ""), ...rows].join("\n")}\n`);
  console.log(`${slug}: ${list.length} corrections applied and logged.`);

  if (approve) {
    if (v.length) throw new Error("Fix the invariant notes before approving.");
    const out = { ...guide, meta: { ...guide.meta, reviewedBy: "human" as const } };
    const file = path.join(ROOT, "data", "library", `${slug}.json`);
    await writeFile(
      file,
      await format(JSON.stringify(Guide.parse(out)), { ...(await resolveConfig(ROOT_FILE)), parser: "json" }),
    );
    console.log(`Approved: wrote ${path.relative(ROOT, file)}.`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
