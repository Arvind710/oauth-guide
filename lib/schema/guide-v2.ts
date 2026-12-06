import { z } from "zod";
import { Claim } from "./guide";

/**
 * Timeline guide format (`/guides/<slug>` for library guides). One end-to-end timeline
 * from "do I need my own OAuth app" to a working connection and launch, with
 * every step labelled by who does it, how long it takes and what goes wrong.
 *
 * Totals are not stored: `lib/lab/path.ts` computes them from the steps that
 * apply to the reader's path, so the diagram cannot drift from the timeline.
 * Claims reuse the v1 `Claim` shape, so evidence tags and sources render as on
 * every other guide.
 */

/** Who does the step. "done-for-you" means the guide generates it. */
export const OWNERS = ["done-for-you", "your-agent", "you-only", "provider", "customer-admin"] as const;
export const LabOwner = z.enum(OWNERS);
export type LabOwner = z.infer<typeof LabOwner>;

export const EFFORTS = ["none", "low", "medium", "high"] as const;
export const Effort = z.enum(EFFORTS);

/** The reader's path. A step without `when` applies to every path. */
export const ACCOUNT_TYPES = ["personal", "workspace"] as const;
export const AUDIENCES = ["testing", "internal", "public"] as const;
export const TIERS = ["non-sensitive", "sensitive", "restricted"] as const;

export const PathFilter = z.object({
  account: z.array(z.enum(ACCOUNT_TYPES)).optional(),
  audience: z.array(z.enum(AUDIENCES)).optional(),
  tier: z.array(z.enum(TIERS)).optional(),
});
export type PathFilter = z.infer<typeof PathFilter>;

const nonEmpty = z.string().trim().min(1);
const httpUrl = z.url({ protocol: /^https?$/ });

/** Minutes of hands-on work and days of waiting (a range; 0 when none). */
export const StepTime = z.object({
  activeMin: z.tuple([z.number().nonnegative(), z.number().nonnegative()]),
  waitDays: z.tuple([z.number().nonnegative(), z.number().nonnegative()]).optional(),
  basis: nonEmpty,
});

export const Action = z.object({
  /** What to do, imperative. May contain {{placeholders}} filled from the reader's inputs. */
  do: nonEmpty,
  /** Where, as a console path: "Google Auth platform › Clients › Create client". */
  where: nonEmpty.optional(),
  /** Exact field values to enter. */
  values: z.array(z.object({ field: nonEmpty, value: nonEmpty })).optional(),
  /** What you should see when it worked. */
  expect: nonEmpty.optional(),
  url: httpUrl.optional(),
});

export const Media = z.object({
  /** File under docs/evidence/screenshots/ (served at /evidence/<file>). */
  file: z.string().regex(/^[a-z0-9-]+\.(png|gif)$/),
  alt: nonEmpty,
  caption: nonEmpty,
  /** Hands-on finding ID, e.g. GC10. */
  ref: nonEmpty,
});

export const Pitfall = z.object({
  what: nonEmpty,
  /** Exact error text, so a search for it lands here. */
  error: nonEmpty.optional(),
  fix: nonEmpty,
  claimIds: z.array(nonEmpty).default([]),
  /** A blocker stops the path until fixed (shown in the diagram); otherwise it costs time. */
  blocker: z.boolean().default(false),
});

export const ARTIFACTS = [
  "config",
  "code",
  "limited-use",
  "privacy-section",
  "justification",
  "video-script",
  "pilot-brief",
  "admin-note",
  "reviewer-reply",
  "dns-record",
] as const;
export const ArtifactKey = z.enum(ARTIFACTS);
export type ArtifactKey = z.infer<typeof ArtifactKey>;

export const LabStep = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: nonEmpty,
  /** One line: why this step exists. */
  why: nonEmpty,
  owner: LabOwner,
  /** Why it has this owner (e.g. "needs your signature on Google's terms"). */
  ownerWhy: nonEmpty.optional(),
  time: StepTime,
  effort: Effort,
  when: PathFilter.optional(),
  /** Short label for the diagram node. */
  short: nonEmpty,
  actions: z.array(Action).default([]),
  media: z.array(Media).default([]),
  pitfalls: z.array(Pitfall).default([]),
  /** A task to paste into the developer's own agent (Claude in Chrome, Claude Code…). */
  agentTask: nonEmpty.optional(),
  artifacts: z.array(ArtifactKey).default([]),
  links: z.array(z.object({ label: nonEmpty, url: httpUrl })).default([]),
  claims: z.array(Claim).default([]),
});
export type LabStep = z.infer<typeof LabStep>;

/**
 * How a phase counts in the totals: "core" is the critical path to a first
 * working connection; "parallel" runs alongside it; "launch" follows it;
 * "ongoing" recurs after launch and is reported separately.
 */
export const PHASE_KINDS = ["core", "parallel", "launch", "ongoing"] as const;

export const Phase = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(PHASE_KINDS),
  title: nonEmpty,
  summary: nonEmpty,
  steps: z.array(LabStep).min(1),
});
export type Phase = z.infer<typeof Phase>;

export const ScopeOption = z.object({
  scope: nonEmpty,
  label: nonEmpty,
  tier: z.enum(TIERS),
  use: nonEmpty,
  claimId: nonEmpty,
});

/** What the developer needs before starting, for the chosen path. */
export const Prerequisite = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  need: nonEmpty,
  why: nonEmpty,
  when: PathFilter.optional(),
  /** Step that produces it, if the guide covers getting it. */
  stepId: z.string().optional(),
});

export const LabGuide = z.object({
  schemaVersion: z.literal("lab-1"),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  product: nonEmpty,
  provider: nonEmpty,
  lastReviewed: z.iso.date(),
  /** The page title in the developer's words, e.g. "Let your users connect their Gmail to your app". */
  headline: nonEmpty.optional(),
  /** One line under the title: what the developer ends up with. */
  tagline: nonEmpty.optional(),
  /** What you need to start and how the page works, in a sentence or two. */
  intro: nonEmpty,
  prerequisites: z.array(Prerequisite).min(1),
  scopes: z.array(ScopeOption).min(1),
  /** Provider endpoints the generated code uses. */
  endpoints: z.object({
    authorize: httpUrl,
    token: httpUrl,
    revoke: httpUrl.optional(),
    firstCall: z.object({ method: z.enum(["GET", "POST"]), url: httpUrl, label: nonEmpty }),
    extraAuthParams: z.record(z.string(), z.string()).default({}),
  }),
  phases: z.array(Phase).min(1),
});
export type LabGuide = z.infer<typeof LabGuide>;
