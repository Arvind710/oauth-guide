import { z } from "zod";
import { JOURNEY_STATES } from "./constants";

export { JOURNEY_STATES };

/**
 * The guide contract (architecture §4). Every persisted or transmitted guide
 * is validated against this schema; HTML, Markdown and MCP views are renders
 * of it (A7). Semantic rules that span fields live in lib/rules/invariants.ts.
 */

export const TAGS = ["T", "T-probe", "S", "R", "I", "?"] as const;
export const CONFIDENT_TAGS = ["T", "T-probe", "S", "R"] as const;
export const STAGES = ["testing", "private", "public", "after_approval"] as const;
export const AUDIENCE_STAGES = ["testing", "private", "public"] as const;
export const OWNERS = ["agent", "developer", "provider", "customer_admin"] as const;
export const DIFFICULTIES = ["easy", "moderate", "hard", "very_hard", "blocked"] as const;
export const ACCOUNT_TYPES = ["personal", "company", "enterprise"] as const;
export const PATTERNS = ["P1", "P2", "P3", "P4", "P5", "P6", "NOT_OAUTH2"] as const;
export const SECTION_KEYS = [
  "verdict", "needOwnApp", "scopes", "startNow", "steps",
  "afterApproval", "usersSee", "blockers", "adminKit", "composio", "evidence",
] as const; // prettier-ignore

export const Tag = z.enum(TAGS);
export const Stage = z.enum(STAGES);
export const AudienceStage = z.enum(AUDIENCE_STAGES);
export const JourneyState = z.enum(JOURNEY_STATES);
export const Owner = z.enum(OWNERS);
export const Difficulty = z.enum(DIFFICULTIES);
export const AccountType = z.enum(ACCOUNT_TYPES);
export const Pattern = z.enum(PATTERNS);

const isoDate = z.iso.date();
const httpUrl = z.url({ protocol: /^https?$/ });
const ulid = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, "must be a ULID");
const nonEmpty = z.string().trim().min(1);

export const Source = z.object({
  url: httpUrl,
  title: nonEmpty,
  retrievedAt: isoDate,
  quote: z.string().max(300),
});

export const Claim = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9._-]*$/i, "claim IDs use letters, digits, '.', '_' and '-'"),
  text: nonEmpty,
  tag: Tag,
  sources: z.array(Source),
  basis: nonEmpty.optional(),
  errorStrings: z.array(nonEmpty).optional(),
  lastChecked: isoDate,
  check: z.object({
    status: z.enum(["confirmed", "downgraded", "corrected", "unknown"]),
    note: nonEmpty.optional(),
  }),
});

/**
 * Typed inputs to the difficulty rule (A22), each backed by a claim in the
 * guide (`claimIds`). They let the rule be recomputed and checked (INV-6).
 */
export const StageFacts = z.object({
  /** "unknown" is treated as required by the difficulty rule (conservative). */
  reviewRequired: z.union([z.boolean(), z.literal("unknown")]),
  /** "listing": a directory or marketplace listing gates distribution. */
  reviewKind: z.enum(["review", "listing"]).optional(),
  securityAssessment: z.union([z.boolean(), z.literal("unknown")]),
  /** Any fee to reach this stage, one-off or recurring. */
  anyFee: z.union([z.boolean(), z.literal("unknown")]),
  /** One-off cost in USD when known and stated in USD; null when unknown or another currency. */
  oneOffCostUsd: z.number().nonnegative().nullable(),
  prerequisites: z.array(
    z.object({ kind: z.enum(["off_console", "legal_entity", "partner_programme"]), claimId: nonEmpty }),
  ),
  endUserWarning: z.boolean(),
  ineligibleAccountTypes: z.array(AccountType),
  claimIds: z.array(nonEmpty),
});

export const StageVerdict = z.object({
  stage: AudienceStage,
  difficulty: Difficulty,
  difficultyReason: nonEmpty,
  facts: StageFacts,
  blockedWayOut: Claim.optional(),
  trigger: Claim,
  reviewRequired: Claim,
  effort: Claim,
  wait: z.object({
    claim: Claim,
    lowDays: z.number().nonnegative().optional(),
    highDays: z.number().nonnegative().optional(),
    unknown: z.boolean(),
  }),
  cost: z.object({ oneOff: Claim, recurring: Claim.optional() }),
});

export const Step = z.object({
  id: nonEmpty,
  stage: Stage,
  journeyState: JourneyState,
  title: nonEmpty,
  owner: Owner,
  estTime: Claim.optional(),
  environment: z.enum(["dev", "staging", "prod"]).optional(),
  checklist: z.array(z.object({ item: nonEmpty, claim: Claim })).optional(),
  claims: z.array(Claim),
  officialLink: httpUrl.optional(),
});

export const Inputs = z.object({
  audience: AudienceStage.optional(),
  useCase: z.string().max(300).optional(),
  accountType: AccountType.optional(),
  dataOnServers: z.boolean().optional(),
  assumedDefaults: z.array(z.string()),
});

export const Sections = z.object({
  verdict: z.object({
    byStage: z.array(StageVerdict),
    doThisNext: z.object({ byState: z.partialRecord(JourneyState, nonEmpty), default: nonEmpty }),
  }),
  needOwnApp: z.object({
    managedAvailable: z.union([z.boolean(), z.literal("unknown")]),
    snapshotDate: isoDate,
    claims: z.array(Claim),
  }),
  scopes: z.object({
    tiers: z.array(
      z.object({
        scope: nonEmpty,
        tier: z.enum(["basic", "sensitive", "restricted", "admin", "unknown"]),
        claim: Claim,
      }),
    ),
    options: z.array(z.object({ title: nonEmpty, tradeoff: nonEmpty, claims: z.array(Claim) })),
  }),
  startNow: z.array(
    z.object({ id: nonEmpty, item: nonEmpty, owner: Owner, leadTime: Claim.optional(), claims: z.array(Claim) }),
  ),
  steps: z.array(Step),
  afterApproval: z.array(z.object({ obligation: nonEmpty, recurrence: nonEmpty.optional(), claims: z.array(Claim) })),
  usersSee: z.object({
    byStage: z.array(z.object({ stage: Stage, claims: z.array(Claim) })),
    briefingNote: z.string(),
  }),
  blockers: z.array(z.object({ title: nonEmpty, journeyState: JourneyState, cause: Claim, recovery: z.array(Claim) })),
  adminKit: z.object({ when: z.array(Claim), note: z.string() }),
  composio: z.object({ claims: z.array(Claim), callbackUri: Claim.optional() }),
  evidence: z.object({
    conflicts: z.array(z.object({ topic: nonEmpty, claims: z.array(nonEmpty) })),
    corrections: z.array(z.object({ claimId: nonEmpty, before: nonEmpty, after: nonEmpty, reason: nonEmpty })),
    unknowns: z.array(z.object({ topic: nonEmpty, howToFindOut: nonEmpty })),
  }),
  /**
   * Follow-up research from the copilot (A20, A32): one narrow question,
   * researched and self-checked, appended as a new guide version.
   */
  followUps: z
    .array(z.object({ id: nonEmpty, topic: nonEmpty, answeredAt: isoDate, claims: z.array(Claim) }))
    .default([]),
});

export const Guide = z.object({
  schemaVersion: z.literal(1),
  slug: z.string().regex(/^[a-z0-9][a-z0-9_-]*(~[0-9a-f]{8,12})?$/, "slug: toolkit slug, optional ~inputs hash"),
  version: ulid,
  origin: z.enum(["library", "live"]),
  resolved: z.object({
    product: nonEmpty,
    provider: nonEmpty,
    devDomain: nonEmpty,
    authType: z.enum(["oauth2", "oauth1", "api_key", "basic", "other"]),
    assumption: nonEmpty.optional(),
    alternatives: z.array(z.object({ label: nonEmpty, query: nonEmpty })),
  }),
  inputs: Inputs,
  pattern: Pattern,
  providerPathRef: z
    .string()
    .regex(/^[a-z0-9-]+@\d{4}-\d{2}-\d{2}$/)
    .optional(),
  sections: Sections,
  /**
   * The same guide in the timeline format (lab-2), assembled after the
   * self-check (A37). Stored loosely and parsed with LabGuide on read, so the
   * two schema files don't import each other.
   */
  timeline: z.unknown().optional(),
  probes: z.array(
    z.object({
      url: httpUrl,
      at: z.iso.datetime(),
      status: z.union([z.number().int(), z.literal("error")]),
      summary: nonEmpty,
      /** The MCP probe's finding (A40). */
      mcp: z
        .object({
          server: httpUrl,
          registrationEndpoint: httpUrl.nullable(),
          pkce: z.array(z.string()),
          scopes: z.array(z.string()),
        })
        .optional(),
    }),
  ),
  meta: z.object({
    generatedAt: z.iso.datetime(),
    models: z.record(z.string(), z.string()),
    stageTimingsMs: z.record(z.string(), z.number().nonnegative()),
    tokens: z.object({ input: z.number().int().nonnegative(), output: z.number().int().nonnegative() }),
    sourcesRead: z.number().int().nonnegative(),
    partial: z.boolean(),
    reviewedBy: z.literal("human").optional(),
    /**
     * Set on a version that only adds follow-up research (A32): the version it
     * extends, at the root of the chain. Everything outside followUps is that
     * version's content, so a library guide's review still applies to it.
     */
    followUpOf: z.string().optional(),
  }),
});

export type Tag = z.infer<typeof Tag>;
export type Stage = z.infer<typeof Stage>;
export type AudienceStage = z.infer<typeof AudienceStage>;
export type JourneyState = z.infer<typeof JourneyState>;
export type Owner = z.infer<typeof Owner>;
export type Pattern = z.infer<typeof Pattern>;
export type Difficulty = z.infer<typeof Difficulty>;
export type AccountType = z.infer<typeof AccountType>;
export type Source = z.infer<typeof Source>;
export type Claim = z.infer<typeof Claim>;
export type StageFacts = z.infer<typeof StageFacts>;
export type StageVerdict = z.infer<typeof StageVerdict>;
export type Step = z.infer<typeof Step>;
export type Inputs = z.infer<typeof Inputs>;
export type Sections = z.infer<typeof Sections>;
export type Guide = z.infer<typeof Guide>;
