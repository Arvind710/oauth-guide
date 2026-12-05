import { isDeepStrictEqual } from "node:util";
import { AUDIENCE_STAGES, CONFIDENT_TAGS, type Guide } from "@/lib/schema/guide";
import { collectClaims } from "./claims";
import { computeDifficulty } from "./difficulty";
import { findQuantities } from "./quantities";

/**
 * Guide invariants INV-1 to INV-9 (architecture §4). Run in the pipeline's
 * self-check (P4) and by `validate-guides` in CI. Pure: returns violations.
 */
export type InvariantId = "INV-1" | "INV-2" | "INV-3" | "INV-4" | "INV-5" | "INV-6" | "INV-7" | "INV-8" | "INV-9";

export interface Violation {
  invariant: InvariantId;
  path: string;
  message: string;
  claimId?: string;
}

export interface InvariantOptions {
  /** Live runs: URLs seen in this run's search, fetch and probe results (INV-4). */
  allowedUrls?: ReadonlySet<string>;
  /** The stored guide with the same slug and version, if any (INV-9). */
  previous?: Guide | null;
}

/** Sections that must have content or an explicit unknown in OAuth guides (INV-8). */
const REQUIRED_CONTENT = ["needOwnApp", "scopes", "steps", "usersSee", "blockers", "composio"] as const;

export function normaliseUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    return u.toString().replace(/\/$/, "");
  } catch {
    return url;
  }
}

export function checkInvariants(guide: Guide, options: InvariantOptions = {}): Violation[] {
  const v: Violation[] = [];
  const claims = collectClaims(guide);
  const ids = new Set<string>();
  const s = guide.sections;
  const isOAuth = guide.pattern !== "NOT_OAUTH2";

  // INV-1: facts live in claims. Claim IDs are unique, references resolve,
  // and free text (titles, items, trade-offs) carries no quantities.
  for (const { claim, path } of claims) {
    if (ids.has(claim.id))
      v.push({ invariant: "INV-1", path, claimId: claim.id, message: `Duplicate claim ID "${claim.id}".` });
    ids.add(claim.id);
  }
  const reference = (id: string, path: string) =>
    ids.has(id) || v.push({ invariant: "INV-1", path, message: `Reference to unknown claim "${id}".` });
  s.verdict.byStage.forEach((verdict, i) => {
    verdict.facts.claimIds.forEach((id, j) => reference(id, `sections.verdict.byStage[${i}].facts.claimIds[${j}]`));
    verdict.facts.prerequisites.forEach((p, j) =>
      reference(p.claimId, `sections.verdict.byStage[${i}].facts.prerequisites[${j}]`),
    );
  });
  s.evidence.conflicts.forEach((c, i) =>
    c.claims.forEach((id, j) => reference(id, `sections.evidence.conflicts[${i}].claims[${j}]`)),
  );
  s.evidence.corrections.forEach((c, i) => reference(c.claimId, `sections.evidence.corrections[${i}].claimId`));

  const freeText: [string, string | undefined][] = [
    ...s.steps.flatMap((st, i) => [
      [`sections.steps[${i}].title`, st.title] as [string, string],
      ...(st.checklist ?? []).map((c, j) => [`sections.steps[${i}].checklist[${j}].item`, c.item] as [string, string]),
    ]),
    ...s.startNow.map((n, i) => [`sections.startNow[${i}].item`, n.item] as [string, string]),
    ...s.afterApproval.flatMap((a, i) => [
      [`sections.afterApproval[${i}].obligation`, a.obligation] as [string, string],
      [`sections.afterApproval[${i}].recurrence`, a.recurrence] as [string, string | undefined],
    ]),
    ...s.scopes.options.flatMap((o, i) => [
      [`sections.scopes.options[${i}].title`, o.title] as [string, string],
      [`sections.scopes.options[${i}].tradeoff`, o.tradeoff] as [string, string],
    ]),
    ...s.blockers.map((b, i) => [`sections.blockers[${i}].title`, b.title] as [string, string]),
  ];
  for (const [path, text] of freeText) {
    const found = text ? findQuantities(text) : [];
    if (found.length > 0)
      v.push({
        invariant: "INV-1",
        path,
        message: `Free text states a quantity (${found.join(", ")}); move it into a claim.`,
      });
  }

  for (const { claim, path } of claims) {
    // INV-2: confident tags need a source with a quote.
    if (
      (CONFIDENT_TAGS as readonly string[]).includes(claim.tag) &&
      !claim.sources.some((src) => src.quote.trim() !== "")
    )
      v.push({
        invariant: "INV-2",
        path,
        claimId: claim.id,
        message: `Tag ${claim.tag} needs at least one source with a quote.`,
      });
    // INV-3: a quantity needs a basis, or the claim is tagged "?".
    const quantities = findQuantities(claim.text);
    if (quantities.length > 0 && !claim.basis && claim.tag !== "?")
      v.push({
        invariant: "INV-3",
        path,
        claimId: claim.id,
        message: `States ${quantities.join(", ")} without a basis.`,
      });
    // INV-4: live sources must come from this run's tool results.
    if (options.allowedUrls)
      claim.sources.forEach((src, j) => {
        if (!options.allowedUrls!.has(normaliseUrl(src.url)))
          v.push({
            invariant: "INV-4",
            path: `${path}.sources[${j}]`,
            claimId: claim.id,
            message: `URL not seen in this run: ${src.url}`,
          });
      });
  }

  // INV-5: OAuth guides have one verdict per audience stage.
  if (isOAuth)
    for (const stage of AUDIENCE_STAGES) {
      const count = s.verdict.byStage.filter((x) => x.stage === stage).length;
      if (count !== 1)
        v.push({
          invariant: "INV-5",
          path: "sections.verdict.byStage",
          message: `Expected one "${stage}" verdict, found ${count}.`,
        });
    }

  s.verdict.byStage.forEach((verdict, i) => {
    const path = `sections.verdict.byStage[${i}]`;
    // INV-6: stored difficulty equals the rule's output.
    const expected = computeDifficulty({
      facts: verdict.facts,
      wait: verdict.wait,
      accountType: guide.inputs.accountType,
    });
    if (expected.level !== verdict.difficulty || expected.reason !== verdict.difficultyReason)
      v.push({
        invariant: "INV-6",
        path,
        message: `Difficulty is "${verdict.difficulty}" but the rule gives "${expected.level}" (${expected.reason})`,
      });
    // INV-7: Blocked needs a way out.
    if (verdict.difficulty === "blocked" && !verdict.blockedWayOut)
      v.push({ invariant: "INV-7", path, message: "Blocked stage without a way out." });
  });

  // INV-8: required sections have content or an explicit unknown.
  if (isOAuth) {
    const unknownTopics = new Set(s.evidence.unknowns.map((u) => u.topic));
    const empty: Record<(typeof REQUIRED_CONTENT)[number], boolean> = {
      needOwnApp: s.needOwnApp.claims.length === 0,
      scopes: s.scopes.tiers.length === 0,
      steps: s.steps.length === 0,
      usersSee: s.usersSee.byStage.length === 0,
      blockers: s.blockers.length === 0,
      composio: s.composio.claims.length === 0,
    };
    for (const key of REQUIRED_CONTENT)
      if (empty[key] && !unknownTopics.has(key))
        v.push({
          invariant: "INV-8",
          path: `sections.${key}`,
          message: `Section "${key}" is empty without an explicit unknown.`,
        });
    if (!s.composio.callbackUri && !unknownTopics.has("composio.callbackUri"))
      v.push({
        invariant: "INV-8",
        path: "sections.composio.callbackUri",
        message: "OAuth guide without a Composio callback URI or an explicit unknown.",
      });
  }

  // INV-9: a persisted version never changes.
  if (options.previous && options.previous.version === guide.version && !isDeepStrictEqual(options.previous, guide))
    v.push({
      invariant: "INV-9",
      path: "version",
      message: `Version ${guide.version} already exists with different content; create a new version.`,
    });

  return v;
}

export function formatViolations(violations: Violation[]): string {
  return violations
    .map((x) => `${x.invariant} ${x.path}${x.claimId ? ` (${x.claimId})` : ""}: ${x.message}`)
    .join("\n");
}
