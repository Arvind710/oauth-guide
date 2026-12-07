import type { z } from "zod";
import type { Claim, Sections, StageFacts, StageVerdict, Tag } from "@/lib/schema/guide";
import { parseStructured, type ModelClient, type ModelResult } from "./anthropic";
import { draftSystem, draftUser, type DraftGroupKey } from "./prompts/draft";
import { DraftGroup1, DraftGroup2, DraftGroup3, type DraftClaim, type EvidenceNote } from "./types";

/**
 * P3 draft: three structured-output calls in parallel (no tools), then code
 * turns draft claims into schema claims. Sources are copied from the cited
 * notes, so every source URL is one this run saw (INV-4).
 */
export interface Drafts {
  g1?: DraftGroup1;
  g2?: DraftGroup2;
  g3?: DraftGroup3;
}

const SCHEMAS = { g1: DraftGroup1, g2: DraftGroup2, g3: DraftGroup3 } as const;
export const GROUP_SECTIONS: Record<DraftGroupKey, string[]> = {
  g1: ["verdict", "needOwnApp", "scopes", "startNow"],
  g2: ["steps", "afterApproval", "usersSee"],
  g3: ["blockers", "adminKit", "composio"],
};

export async function draftGroup<K extends DraftGroupKey>(
  model: ModelClient,
  group: K,
  context: string,
  notes: EvidenceNote[],
): Promise<{ data: Drafts[K]; result: ModelResult }> {
  const schema = SCHEMAS[group];
  const result = await model.call({
    key: `draft.${group}`,
    stage: "draft",
    system: draftSystem(group),
    messages: [{ role: "user", content: draftUser(context, notes) }],
    schema,
  });
  return { data: parseStructured(schema as z.ZodType<unknown>, result.final) as Drafts[K], result };
}

/** Converts draft claims to schema claims; fixes tags to match the cited notes. */
export class ClaimFactory {
  private ids = new Set<string>();
  /** Model claim ID → final claim ID (first occurrence), for references such as conflicts. */
  readonly rawIds = new Map<string, string>();
  private notes: Map<string, EvidenceNote>;

  constructor(
    notes: EvidenceNote[],
    private today: string,
  ) {
    this.notes = new Map(notes.map((n) => [n.id, n]));
  }

  uniqueId(raw: string): string {
    const base =
      raw
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^[^a-z0-9]+/, "") || "claim";
    let id = base;
    for (let i = 2; this.ids.has(id); i++) id = `${base}-${i}`;
    this.ids.add(id);
    return id;
  }

  claim(d: DraftClaim): Claim {
    const cited = [...new Set(d.noteIds)].map((id) => this.notes.get(id)).filter((n): n is EvidenceNote => !!n);
    const id = this.uniqueId(d.id);
    if (!this.rawIds.has(d.id)) this.rawIds.set(d.id, id);
    return {
      id,
      text: d.text.trim() || "Not stated.",
      tag: tagFor(d.tag, cited),
      sources: cited.map((n) => ({ url: n.url, title: n.title, quote: clampQuote(n.quote), retrievedAt: this.today })),
      ...(d.basis ? { basis: d.basis } : {}),
      ...(d.errorStrings.length > 0 ? { errorStrings: d.errorStrings } : {}),
      lastChecked: this.today,
      check: { status: "unknown" },
    };
  }

  /** A claim for a gap, e.g. a section not researched in time. */
  unknown(id: string, text: string): Claim {
    return {
      id: this.uniqueId(id),
      text,
      tag: "?",
      sources: [],
      lastChecked: this.today,
      check: { status: "unknown" },
    };
  }

  noteUrl(id: string | null): string | undefined {
    return id ? this.notes.get(id)?.url : undefined;
  }
}

/** The tag a claim may carry given its cited notes (A12): the model's tag is advisory. */
/** Source quotes are capped at 300 characters by the schema; cut at a word and mark the cut. */
export function clampQuote(q: string, max = 300): string {
  if (q.length <= max) return q;
  const cut = q.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2))}…`;
}

export function tagFor(requested: DraftClaim["tag"], cited: EvidenceNote[]): Tag {
  if (requested === "?" || cited.length === 0) return "?";
  if (requested === "I") return "I";
  if (cited.some((n) => n.kind === "hands_on")) return "T";
  // Tested on a related product (plan 1f): at most an inference for this one, unless a source says it.
  if (cited.every((n) => n.kind === "related")) return "I";
  if (cited.some((n) => n.kind === "official" || n.kind === "composio")) return "S";
  if (cited.some((n) => n.kind === "probe")) return "T-probe";
  return "R";
}

const tri = (v: "yes" | "no" | "unknown") => (v === "unknown" ? ("unknown" as const) : v === "yes");

type Prerequisite = { kind: StageFacts["prerequisites"][number]["kind"]; label: string; claim: Claim };

function verdictFrom(
  s: DraftGroup1["stages"][number],
  f: ClaimFactory,
  prereqs: Map<string, Prerequisite>,
): Omit<StageVerdict, "difficulty" | "difficultyReason"> {
  // A prerequisite shared by several stages becomes one claim (and one start-now item).
  const prerequisites = s.prerequisites.map((p) => {
    const key = p.label.trim().toLowerCase();
    const existing = prereqs.get(key);
    if (existing) return existing;
    const made = { kind: p.kind, label: p.label.trim(), claim: f.claim(p.claim) };
    prereqs.set(key, made);
    return made;
  });
  const trigger = f.claim(s.trigger);
  const reviewRequired = f.claim(s.review);
  const effort = f.claim(s.effort);
  const waitClaim = f.claim(s.wait);
  const oneOff = f.claim(s.costOneOff);
  const recurring = s.costRecurring ? f.claim(s.costRecurring) : undefined;
  const blockedWayOut = s.blockedWayOut ? f.claim(s.blockedWayOut) : undefined;
  const unknownWait = s.waitHighDays === null || waitClaim.tag === "?";
  const facts: StageFacts = {
    reviewRequired: tri(s.reviewRequired),
    ...(s.reviewKind !== "none" ? { reviewKind: s.reviewKind } : {}),
    securityAssessment: tri(s.securityAssessment),
    anyFee: tri(s.anyFee),
    oneOffCostUsd: s.oneOffCostUsd,
    prerequisites: prerequisites.map((p) => ({ kind: p.kind, claimId: p.claim.id })),
    endUserWarning: s.endUserWarning,
    ineligibleAccountTypes: s.ineligibleAccountTypes,
    claimIds: [trigger, reviewRequired, effort, waitClaim, oneOff, ...prerequisites.map((p) => p.claim)].map(
      (c) => c.id,
    ),
  };
  return {
    stage: s.stage,
    facts,
    ...(blockedWayOut ? { blockedWayOut } : {}),
    trigger,
    reviewRequired,
    effort,
    wait: {
      claim: waitClaim,
      ...(unknownWait
        ? {}
        : { lowDays: Math.min(s.waitLowDays ?? s.waitHighDays!, s.waitHighDays!), highDays: s.waitHighDays! }),
      unknown: unknownWait,
    },
    cost: { oneOff, ...(recurring ? { recurring } : {}) },
  };
}

/** Placeholder verdict for a stage that was not drafted (deadline or failure). */
export function unknownVerdict(stage: StageVerdict["stage"], f: ClaimFactory, why: string) {
  const u = (part: string) => f.unknown(`v-${stage}-${part}`, `${why} (${part}).`);
  return {
    stage,
    facts: {
      reviewRequired: "unknown" as const,
      securityAssessment: "unknown" as const,
      anyFee: "unknown" as const,
      oneOffCostUsd: null,
      prerequisites: [],
      endUserWarning: false,
      ineligibleAccountTypes: [],
      claimIds: [],
    },
    trigger: u("trigger"),
    reviewRequired: u("review"),
    effort: u("effort"),
    wait: { claim: u("wait"), unknown: true },
    cost: { oneOff: u("cost") },
  };
}

export type DraftSections = Omit<Sections, "verdict" | "needOwnApp" | "evidence" | "followUps"> & {
  verdictStages: Omit<StageVerdict, "difficulty" | "difficultyReason">[];
  needOwnAppClaims: Claim[];
  unknowns: { topic: string; howToFindOut: string }[];
  conflicts: { topic: string; claims: string[] }[];
  pattern?: DraftGroup1["pattern"];
};

/**
 * Assemble the drafted groups into sections. Missing groups (deadline or
 * failure) become explicit unknowns, never silent gaps (INV-8).
 */
export function assemble(drafts: Drafts, f: ClaimFactory, missingReason: string): DraftSections {
  const { g1, g2, g3 } = drafts;
  const unknowns: DraftSections["unknowns"] = [];
  const missing = (keys: string[]) =>
    keys.forEach((k) =>
      unknowns.push({ topic: k, howToFindOut: `${missingReason}; regenerate the guide or check the provider's docs.` }),
    );

  // Group 1
  const verdictStages: DraftSections["verdictStages"] = [];
  const prereqs = new Map<string, Prerequisite>();
  if (g1) {
    for (const stage of ["testing", "private", "public"] as const) {
      const s = g1.stages.find((x) => x.stage === stage);
      verdictStages.push(s ? verdictFrom(s, f, prereqs) : unknownVerdict(stage, f, "Not established from sources"));
    }
  } else {
    for (const stage of ["testing", "private", "public"] as const)
      verdictStages.push(unknownVerdict(stage, f, missingReason));
    missing(["needOwnApp", "scopes"]);
  }
  const claims = (ds: DraftClaim[]) => ds.map((d) => f.claim(d));

  // Group 2
  if (!g2) missing(["steps", "usersSee"]);
  // Group 3
  if (!g3) missing(["blockers", "composio", "composio.callbackUri"]);

  const out: DraftSections = {
    pattern: g1?.pattern,
    verdictStages,
    needOwnAppClaims: g1 ? claims(g1.needOwnApp) : [],
    scopes: g1
      ? {
          tiers: g1.scopes.tiers.map((t) => ({ scope: t.scope, tier: t.tier, claim: f.claim(t.claim) })),
          options: g1.scopes.options.map((o) => ({ title: o.title, tradeoff: o.tradeoff, claims: claims(o.claims) })),
        }
      : { tiers: [], options: [] },
    startNow: [
      ...(g1?.startNow ?? []).map((n) => ({
        id: f.uniqueId(n.id),
        item: n.item,
        owner: n.owner,
        ...(n.leadTime ? { leadTime: f.claim(n.leadTime) } : {}),
        claims: claims(n.claims),
      })),
      // Off-console prerequisites are long-lead items: they live in Start now.
      ...[...prereqs.values()].map((p) => ({
        id: f.uniqueId(`prereq-${p.claim.id}`),
        item: p.label,
        owner: "developer" as const,
        claims: [p.claim],
      })),
    ],
    steps: (g2?.steps ?? []).map((s) => {
      const link = f.noteUrl(s.officialLinkNoteId);
      return {
        id: f.uniqueId(s.id),
        stage: s.stage,
        journeyState: s.journeyState,
        title: s.title,
        owner: s.owner,
        ...(s.estTime ? { estTime: f.claim(s.estTime) } : {}),
        ...(s.environment ? { environment: s.environment } : {}),
        ...(s.checklist.length > 0
          ? { checklist: s.checklist.map((c) => ({ item: c.item, claim: f.claim(c.claim) })) }
          : {}),
        claims: claims(s.claims),
        ...(link ? { officialLink: link } : {}),
      };
    }),
    afterApproval: (g2?.afterApproval ?? []).map((a) => ({
      obligation: a.obligation,
      ...(a.recurrence ? { recurrence: a.recurrence } : {}),
      claims: claims(a.claims),
    })),
    usersSee: g2
      ? {
          byStage: g2.usersSee.byStage.map((u) => ({ stage: u.stage, claims: claims(u.claims) })),
          briefingNote: g2.usersSee.briefingNote,
        }
      : { byStage: [], briefingNote: "" },
    blockers: (g3?.blockers ?? []).map((b) => ({
      title: b.title,
      journeyState: b.journeyState,
      cause: f.claim(b.cause),
      recovery: claims(b.recovery),
    })),
    adminKit: g3 ? { when: claims(g3.adminKit.when), note: g3.adminKit.note } : { when: [], note: "" },
    composio: { claims: g3 ? claims(g3.composio) : [] },
    unknowns: [...unknowns, ...(g3?.unknowns ?? [])],
    conflicts: [],
  };
  // Conflicts reference model claim IDs; keep only those that resolve.
  out.conflicts = (g3?.conflicts ?? [])
    .map((c) => ({
      topic: c.topic,
      claims: c.claimIds.map((id) => f.rawIds.get(id)).filter((id): id is string => !!id),
    }))
    .filter((c) => c.claims.length > 0);
  return out;
}
