import { z } from "zod";

/**
 * Intermediate data passed between pipeline stages (architecture §5.1).
 * Model-facing schemas use required + nullable fields, which structured
 * output handles more reliably than optional ones.
 */
export const RESEARCH_TOPICS = [
  "registration", "scopes", "review", "prerequisites", "test_mode", "wait", "cost",
  "consent_screen", "admin_gate", "tokens", "errors", "after_approval",
] as const; // prettier-ignore

/**
 * A sourced fact from research (P2), a probe (P2b), the Composio snapshot,
 * or a hands-on evidence pack (library runs only, A6).
 */
export interface EvidenceNote {
  id: string;
  kind: "official" | "reported" | "probe" | "composio" | "hands_on";
  topic: string;
  fact: string;
  url: string;
  title: string;
  quote: string;
}

export const ResolveOutput = z.object({
  found: z.boolean(),
  product: z.string(),
  provider: z.string(),
  /** Lower-case toolkit-style slug, e.g. "gmail", "asana". */
  slug: z.string(),
  devDocsUrl: z.string(),
  officialDomains: z.array(z.string()),
  authType: z.enum(["oauth2", "oauth1", "api_key", "basic", "other"]),
  authorizeUrl: z.string().nullable(),
  authEvidence: z.object({ url: z.string(), title: z.string(), quote: z.string() }).nullable(),
  assumption: z.string().nullable(),
  alternatives: z.array(z.object({ label: z.string(), query: z.string() })),
});
export type ResolveOutput = z.infer<typeof ResolveOutput>;

/** Research notes as the model returns them; `kind` is decided in code from the domain. */
export const ResearchOutput = z.object({
  notes: z.array(
    z.object({
      topic: z.string(),
      fact: z.string(),
      url: z.string(),
      title: z.string(),
      quote: z.string(),
    }),
  ),
  gaps: z.array(z.object({ topic: z.string(), howToFindOut: z.string() })),
});

/** Lenient reader for free-text JSON: missing fields default, bad notes are skipped. */
export const LenientResearch = z.object({
  notes: z
    .array(z.unknown())
    .catch([])
    .transform((xs) =>
      xs.flatMap((x) => {
        const n = z
          .object({
            topic: z.string().catch("other"),
            fact: z.string().catch(""),
            url: z.string(),
            title: z.string().catch(""),
            quote: z.string(),
          })
          .safeParse(x);
        return n.success ? [n.data] : [];
      }),
    ),
  gaps: z.array(z.object({ topic: z.string(), howToFindOut: z.string().catch("") })).catch([]),
});
export type ResearchOutput = z.infer<typeof ResearchOutput>;

export const DraftClaim = z.object({
  id: z.string(),
  text: z.string(),
  tag: z.enum(["S", "R", "T-probe", "I", "?"]),
  noteIds: z.array(z.string()),
  basis: z.string().nullable(),
  errorStrings: z.array(z.string()),
});
export type DraftClaim = z.infer<typeof DraftClaim>;

const yesNoUnknown = z.enum(["yes", "no", "unknown"]);
const audience = z.enum(["testing", "private", "public"]);
const stage = z.enum(["testing", "private", "public", "after_approval"]);
const owner = z.enum(["agent", "developer", "provider", "customer_admin"]);
const journey = z.enum(["S0", "S1", "S1a", "S1b", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9", "S10", "S11", "S12"]);

export const DraftGroup1 = z.object({
  pattern: z.enum(["P1", "P2", "P3", "P4", "P5", "P6"]),
  stages: z.array(
    z.object({
      stage: audience,
      reviewRequired: yesNoUnknown,
      reviewKind: z.enum(["review", "listing", "none"]),
      securityAssessment: yesNoUnknown,
      anyFee: yesNoUnknown,
      oneOffCostUsd: z.number().nullable(),
      prerequisites: z.array(
        z.object({
          kind: z.enum(["off_console", "legal_entity", "partner_programme"]),
          /** Short imperative label, no numbers, e.g. "Verify your domain". */
          label: z.string(),
          claim: DraftClaim,
        }),
      ),
      endUserWarning: z.boolean(),
      ineligibleAccountTypes: z.array(z.enum(["personal", "company", "enterprise"])),
      waitLowDays: z.number().nullable(),
      waitHighDays: z.number().nullable(),
      trigger: DraftClaim,
      review: DraftClaim,
      effort: DraftClaim,
      wait: DraftClaim,
      costOneOff: DraftClaim,
      costRecurring: DraftClaim.nullable(),
      blockedWayOut: DraftClaim.nullable(),
    }),
  ),
  needOwnApp: z.array(DraftClaim),
  scopes: z.object({
    tiers: z.array(
      z.object({
        scope: z.string(),
        tier: z.enum(["basic", "sensitive", "restricted", "admin", "unknown"]),
        claim: DraftClaim,
      }),
    ),
    options: z.array(z.object({ title: z.string(), tradeoff: z.string(), claims: z.array(DraftClaim) })),
  }),
  startNow: z.array(
    z.object({ id: z.string(), item: z.string(), owner, leadTime: DraftClaim.nullable(), claims: z.array(DraftClaim) }),
  ),
});
export type DraftGroup1 = z.infer<typeof DraftGroup1>;

export const DraftGroup2 = z.object({
  steps: z.array(
    z.object({
      id: z.string(),
      stage,
      journeyState: journey,
      title: z.string(),
      owner,
      estTime: DraftClaim.nullable(),
      environment: z.enum(["dev", "staging", "prod"]).nullable(),
      checklist: z.array(z.object({ item: z.string(), claim: DraftClaim })),
      claims: z.array(DraftClaim),
      officialLinkNoteId: z.string().nullable(),
    }),
  ),
  afterApproval: z.array(
    z.object({ obligation: z.string(), recurrence: z.string().nullable(), claims: z.array(DraftClaim) }),
  ),
  usersSee: z.object({
    byStage: z.array(z.object({ stage, claims: z.array(DraftClaim) })),
    briefingNote: z.string(),
  }),
});
export type DraftGroup2 = z.infer<typeof DraftGroup2>;

export const DraftGroup3 = z.object({
  blockers: z.array(
    z.object({ title: z.string(), journeyState: journey, cause: DraftClaim, recovery: z.array(DraftClaim) }),
  ),
  adminKit: z.object({ when: z.array(DraftClaim), note: z.string() }),
  composio: z.array(DraftClaim),
  unknowns: z.array(z.object({ topic: z.string(), howToFindOut: z.string() })),
  conflicts: z.array(z.object({ topic: z.string(), claimIds: z.array(z.string()) })),
});
export type DraftGroup3 = z.infer<typeof DraftGroup3>;

export const SelfCheckOutput = z.object({
  verdicts: z.array(
    z.object({
      claimId: z.string(),
      verdict: z.enum(["supported", "unsupported", "contradicted"]),
      reason: z.string(),
      correctedText: z.string().nullable(),
      noteId: z.string().nullable(),
    }),
  ),
});
export type SelfCheckOutput = z.infer<typeof SelfCheckOutput>;
