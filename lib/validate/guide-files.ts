import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Guide } from "@/lib/schema/guide";
import { ProviderPath, providerPathRef } from "@/lib/schema/provider-path";
import { checkInvariants, formatViolations } from "@/lib/rules/invariants";
import { collectClaims } from "@/lib/rules/claims";

/** Hands-on log sections a library T claim may cite (M5 acceptance). */
const HANDS_ON =
  /^https:\/\/github\.com\/Arvind710\/oauth-guide\/blob\/main\/docs\/evidence\/hands-on\/[a-z]+\.md#[a-z]+\d+$/;

/**
 * Validates committed guide data (A16, EC-L01): schema + invariants for
 * library guides, schema for provider paths. INV-4 (URLs from the run's tool
 * results) applies to live runs only; library guides are human-reviewed.
 */
export interface FileReport {
  file: string;
  errors: string[];
  warnings: string[];
}

async function jsonFiles(dir: string): Promise<string[]> {
  const names = await readdir(dir).catch(() => [] as string[]);
  return names.filter((n) => n.endsWith(".json")).map((n) => path.join(dir, n));
}

async function readJson(file: string): Promise<{ value?: unknown; error?: string }> {
  try {
    return { value: JSON.parse(await readFile(file, "utf8")) };
  } catch (error) {
    return { error: `Invalid JSON: ${(error as Error).message}` };
  }
}

const zodErrors = (issues: { path: PropertyKey[]; message: string }[]) =>
  issues.map((i) => `schema ${i.path.map(String).join(".") || "(root)"}: ${i.message}`);

export async function validateGuideFiles(root: string): Promise<FileReport[]> {
  const reports: FileReport[] = [];
  const providerVersions = new Map<string, string>();

  for (const file of await jsonFiles(path.join(root, "providers"))) {
    const report: FileReport = { file, errors: [], warnings: [] };
    const { value, error } = await readJson(file);
    if (error) report.errors.push(error);
    else {
      const parsed = ProviderPath.safeParse(value);
      if (!parsed.success) report.errors.push(...zodErrors(parsed.error.issues));
      else {
        providerVersions.set(parsed.data.provider, providerPathRef(parsed.data));
        if (path.basename(file, ".json") !== parsed.data.provider)
          report.errors.push(`File name must be "${parsed.data.provider}.json".`);
      }
    }
    reports.push(report);
  }

  for (const file of await jsonFiles(path.join(root, "library"))) {
    const report: FileReport = { file, errors: [], warnings: [] };
    const { value, error } = await readJson(file);
    if (error) report.errors.push(error);
    else {
      const parsed = Guide.safeParse(value);
      if (!parsed.success) report.errors.push(...zodErrors(parsed.error.issues));
      else {
        const guide = parsed.data;
        if (path.basename(file, ".json") !== guide.slug) report.errors.push(`File name must be "${guide.slug}.json".`);
        if (guide.origin !== "library") report.errors.push('Library guides must have origin "library".');
        if (guide.meta.reviewedBy !== "human")
          report.errors.push('Library guides must be human-reviewed (meta.reviewedBy = "human").');
        const violations = checkInvariants(guide);
        if (violations.length) report.errors.push(...formatViolations(violations).split("\n"));
        for (const { claim, path: at } of collectClaims(guide))
          if (claim.tag === "T" && !claim.sources.some((src) => HANDS_ON.test(src.url)))
            report.errors.push(`${at} (${claim.id}): a T claim must cite a hands-on log section.`);
        if (guide.providerPathRef) {
          const current = providerVersions.get(guide.providerPathRef.split("@")[0]);
          if (current && current !== guide.providerPathRef)
            report.warnings.push(
              `References ${guide.providerPathRef}; current provider path is ${current}. Regenerate (EC-L03).`,
            );
        }
      }
    }
    reports.push(report);
  }

  // Samples: unreviewed pipeline output (data/samples). Schema errors fail;
  // remaining rule notes are warnings, as they are on a live guide.
  for (const file of await jsonFiles(path.join(root, "samples"))) {
    const report: FileReport = { file, errors: [], warnings: [] };
    const { value, error } = await readJson(file);
    if (error) report.errors.push(error);
    else {
      const parsed = Guide.safeParse(value);
      if (!parsed.success) report.errors.push(...zodErrors(parsed.error.issues));
      else {
        if (path.basename(file, ".json") !== parsed.data.slug)
          report.errors.push(`File name must be "${parsed.data.slug}.json".`);
        if (parsed.data.origin !== "live") report.errors.push('Samples must have origin "live".');
        const violations = checkInvariants(parsed.data);
        if (violations.length) report.warnings.push(...formatViolations(violations).split("\n"));
      }
    }
    reports.push(report);
  }
  return reports;
}
