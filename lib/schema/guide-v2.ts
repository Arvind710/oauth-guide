import { z } from "zod";
import { LAB_OWNERS } from "./constants";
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
export const OWNERS = LAB_OWNERS;
export const LabOwner = z.enum(OWNERS);
export type LabOwner = z.infer<typeof LabOwner>;

export const EFFORTS = ["none", "low", "medium", "high"] as const;
export const Effort = z.enum(EFFORTS);

const nonEmpty = z.string().trim().min(1);
const httpUrl = z.url({ protocol: /^https?$/ });
const id = z.string().regex(/^[a-z][a-zA-Z0-9-]*$/);
/** A URL that may contain {{field}} placeholders filled from the reader's details (e.g. a Shopify shop). */
const urlTemplate = z.string().regex(/^https:\/\/\S+$/);

/**
 * The reader's answers decide which steps apply. Each guide defines its own
 * questions; `rating` is derived from the rated multi-choice question (the
 * strictest level among the chosen options). A filter matches when, for every
 * key, the reader's answer includes one of the listed values. A step without
 * `when` applies to every reader.
 */
export const PathFilter = z.record(id, z.array(z.string().min(1)).min(1));
export type PathFilter = z.infer<typeof PathFilter>;

export const QuestionOption = z.object({
  value: z.string().min(1),
  label: nonEmpty,
  /** Shown in monospace after the label (e.g. a scope's short name). */
  detail: nonEmpty.optional(),
  /** Level in the guide's rating (multi-choice rated question only). */
  rating: z.string().min(1).optional(),
  /** What this option lets the app do (scope justifications, demo script). */
  use: nonEmpty.optional(),
  /** How the answer reads in filled text, {{answer_<question>}} (default: the label). */
  text: nonEmpty.optional(),
  claimId: nonEmpty.optional(),
});
export const Question = z.object({
  id,
  label: nonEmpty,
  /** One line under the label on what the answer decides (e.g. that the options are OAuth scopes). */
  hint: nonEmpty.optional(),
  /** Where to look beyond the listed options (e.g. the provider's full scope list). */
  link: z.object({ label: nonEmpty, url: httpUrl }).optional(),
  kind: z.enum(["single", "multi"]),
  options: z.array(QuestionOption).min(1),
  default: z.array(z.string()),
});
export type Question = z.infer<typeof Question>;

export const Rating = z.object({
  /** The multi-choice question whose options carry a rating (usually the scopes). */
  question: id,
  /** "Google rates this access as" */
  label: nonEmpty,
  /** Lowest to strictest. */
  levels: z
    .array(z.object({ value: z.string().min(1), means: nonEmpty, tone: z.enum(["low", "medium", "high"]) }))
    .min(1),
  /** When the reader's answers don't match `when`, ratings above the lowest add `text` (e.g. "It doesn't apply to your audience."). */
  outside: z.object({ when: PathFilter, text: nonEmpty }).optional(),
});

/** A detail the reader types once; every value, code sample and draft uses it as {{id}}. */
export const Field = z.object({
  id,
  label: nonEmpty,
  default: z.string(),
  placeholder: nonEmpty.optional(),
  /** Spans both columns. */
  wide: z.boolean().default(false),
});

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

/** "code" (the generated OAuth code) or the key of one of the guide's drafts. */
export const ArtifactKey = z.string().regex(/^[a-z][a-z0-9-]*$/);
export type ArtifactKey = z.infer<typeof ArtifactKey>;

export const LabStep = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: nonEmpty,
  /** One line: why this step exists. */
  why: nonEmpty,
  owner: LabOwner,
  /** Why it has this owner (e.g. "needs your signature on Google's terms"). */
  ownerWhy: nonEmpty.optional(),
  /**
   * Set on a tested guide's steps that the hands-on run did not do (submitting,
   * review, listing…), with why. The step then comes from docs and reports only.
   */
  notTried: nonEmpty.optional(),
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

/**
 * A text the guide writes for the reader: {{field}} placeholders, plus lists
 * computed from the rated question's chosen options: {{scopeShortList}},
 * {{scopeLabelList}}, {{scopeConfigLines}}, {{scopeJustifications}},
 * {{scopeDemoSteps:N}} and {{afterScopeDemo:N}} (numbered from N).
 */
export const Draft = z.object({
  key: z.string().regex(/^[a-z][a-z0-9-]*$/),
  title: nonEmpty,
  /** Who it's for and what to do with it. */
  use: nonEmpty,
  lang: z.enum(["text", "markdown"]),
  body: nonEmpty,
});
export type Draft = z.infer<typeof Draft>;

const AuthParam = z.object({
  key: nonEmpty,
  value: z.string(),
  /** Inline comment in the generated code. */
  comment: nonEmpty.optional(),
  /** Also in the hand-built curl URL. */
  curl: z.boolean().default(false),
});

/** What the generated code needs: endpoints and the provider's OAuth details. */
export const OAuthSpec = z.object({
  authorize: urlTemplate,
  token: urlTemplate,
  revoke: urlTemplate.optional(),
  /** Environment variable prefix: GOOGLE → GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET. */
  envPrefix: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
  /** File name stem, e.g. "gmail-oauth" (gmail-oauth.ts, gmail_oauth.py, gmail-oauth.sh). */
  filename: z.string().regex(/^[a-z][a-z0-9-]*$/),
  /** Stripped from scope values for short names. */
  scopePrefix: z.string().default(""),
  scopeSeparator: z.string().default(" "),
  /** Send a scope parameter. Off where permissions are set in the provider's console (Notion's capabilities). */
  scopeParam: z.boolean().default(true),
  /** Why there's no scope parameter, for the code's comments (when scopeParam is false). */
  scopeNote: z.string().default(""),
  pkce: z.boolean().default(true),
  /** How the client authenticates at the token endpoint. */
  clientAuth: z.enum(["body", "basic"]).default("body"),
  /** Token request body encoding. */
  tokenFormat: z.enum(["form", "json"]).default("form"),
  /** Send Accept: application/json to the token endpoint (GitHub answers form-encoded otherwise). */
  tokenAcceptJson: z.boolean().default(false),
  /** The token response includes the granted scope. */
  grantedScope: z.boolean().default(true),
  /** The provider issues refresh tokens for this flow. */
  refresh: z.boolean().default(true),
  /** The token response includes expires_in (Notion's doesn't). */
  expiresIn: z.boolean().default(true),
  /** How long an access token lasts, in words, for the code's comments. */
  accessTokenLife: nonEmpty.default("about an hour"),
  /** What the provider calls the registered redirect URI, for the code's comments. */
  redirectLabel: nonEmpty.default("the client's Authorized redirect URI"),
  /** The token endpoint can answer HTTP 200 with an "error" field (GitHub does). */
  errorsWith200: z.boolean().default(false),
  authParams: z.array(AuthParam).default([]),
  /** Extra fields in the code exchange (Shopify: expiring=1 for an expiring token with a refresh token). */
  tokenParams: z.record(z.string(), z.string()).default({}),
  /** The callback is signed: verify an HMAC-SHA256 (hex) of the other query parameters, sorted, with the client secret (Shopify). */
  callbackHmac: z.boolean().default(false),
  /** The callback carries a shop parameter that must be a *.myshopify.com host and match the {{shop}} field (Shopify). */
  callbackShop: z.boolean().default(false),
  /** A simple authenticated read that proves the token works; without it the code stops after the token exchange. */
  firstCall: z
    .object({
      method: z.enum(["GET", "POST"]),
      url: urlTemplate,
      label: nonEmpty,
      /** Header carrying the access token; "Authorization" sends "Bearer <token>". */
      authHeader: nonEmpty.default("Authorization"),
      headers: z.record(z.string(), z.string()).default({}),
      /** JSON request body (e.g. a GraphQL query). */
      body: z.string().optional(),
      /** Response fields to print; dotted paths (data.shop.name) print under their last part. */
      fields: z.array(nonEmpty).min(1),
    })
    .optional(),
});
export type OAuthSpec = z.infer<typeof OAuthSpec>;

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
  schemaVersion: z.literal("lab-2"),
  /** Library slugs, or a generated guide's slug with its inputs hash (asana~1a2b3c4d). */
  // Same rule as the research record (guide.ts): generated slugs can contain "_" (microsoft_teams).
  slug: z.string().regex(/^[a-z0-9][a-z0-9_-]*(~[0-9a-f]{8,12})?$/),
  product: nonEmpty,
  provider: nonEmpty,
  /** A host of the app's own (its developer docs or site), for its logo (A44). */
  domain: z.string().optional(),
  lastReviewed: z.iso.date(),
  /** The page title in the developer's words, e.g. "Let your users connect their Gmail to your app". */
  headline: nonEmpty.optional(),
  /** One line under the title: what the developer ends up with. */
  tagline: nonEmpty.optional(),
  /** What you need to start and how the page works, in a sentence or two. */
  intro: nonEmpty,
  prerequisites: z.array(Prerequisite).min(1),
  /** "Tested in {provider}'s console" when true; otherwise "Checked against {provider}'s docs". */
  testedHandsOn: z.boolean(),
  /**
   * The app offers no OAuth 2.0 to third-party apps (EC-B03): the guide replaces the OAuth app with a
   * credential and a first call, has no scopes question or redirect URL, and the page says so.
   */
  noOAuthApp: z.boolean().optional(),
  /** With noOAuthApp: the app registers for OAuth 1.0a (consumer key and secret) instead (EC-B16). */
  oauthVersion: z.literal("1.0a").optional(),
  /** A generated guide whose known problems were sorted into blockers and pitfalls (compose `problems`). */
  problemsSorted: z.boolean().optional(),
  questions: z.array(Question).min(1),
  /** The multi-choice question whose options are OAuth scopes (defaults to the rated question). */
  scopeQuestion: id.optional(),
  rating: Rating.optional(),
  /** Answer combinations that can't happen, with why. */
  invalid: z.array(z.object({ when: PathFilter, reason: nonEmpty })).default([]),
  /** The time-to-launch figure: when `noneWhen` matches there is nothing to launch. */
  launch: z.object({
    noneWhen: PathFilter.optional(),
    none: z.object({ value: nonEmpty, note: nonEmpty }).optional(),
    /** The question whose answer names the launch ("publicly", "to your organisation"). */
    as: z.object({ question: id, labels: z.record(z.string(), nonEmpty) }),
  }),
  fields: z.array(Field).min(1),
  /** Absent when the endpoints aren't known well enough to generate code (some generated guides). */
  oauth: OAuthSpec.optional(),
  drafts: z.array(Draft).default([]),
  phases: z.array(Phase).min(1),
  /**
   * The provider's MCP server, as our probe read it (A40). With a client
   * registration endpoint, an agent connecting through that server can skip
   * creating an OAuth app; the page shows it as another path.
   */
  mcp: z
    .object({
      server: httpUrl,
      registrationEndpoint: httpUrl.nullable(),
      scopes: z.array(z.string()).default([]),
      source: httpUrl,
      checkedOn: z.iso.date(),
    })
    .optional(),
  /**
   * Where to ask the provider what the guide doesn't answer, checked on the
   * provider's pages. Absent on generated guides: `contactFor` derives it.
   */
  contact: z
    .object({
      note: nonEmpty,
      channels: z.array(z.object({ label: nonEmpty, url: httpUrl, use: nonEmpty })).min(1),
    })
    .optional(),
});
export type LabGuide = z.infer<typeof LabGuide>;

/** Cross-references the schema alone can't express. */
export function labGuideProblems(g: LabGuide): string[] {
  const out: string[] = [];
  const qs = new Map(g.questions.map((q) => [q.id, q]));
  const keys = new Set([...qs.keys(), ...(g.rating ? ["rating"] : [])]);
  const values = (k: string) =>
    k === "rating" ? new Set(g.rating?.levels.map((l) => l.value)) : new Set(qs.get(k)?.options.map((o) => o.value));
  const checkFilter = (where: string, f: PathFilter | undefined) => {
    for (const [k, vs] of Object.entries(f ?? {})) {
      if (!keys.has(k)) out.push(`${where}: unknown question "${k}"`);
      else for (const v of vs) if (!values(k).has(v)) out.push(`${where}: "${k}" has no option "${v}"`);
    }
  };
  for (const q of g.questions)
    for (const d of q.default) if (!q.options.some((o) => o.value === d)) out.push(`question ${q.id}: default "${d}"`);
  if (g.rating) {
    const q = qs.get(g.rating.question);
    if (!q || q.kind !== "multi") out.push("rating.question must be a multi-choice question");
    const levels = new Set(g.rating.levels.map((l) => l.value));
    for (const o of q?.options ?? []) if (!o.rating || !levels.has(o.rating)) out.push(`option ${o.value}: rating`);
    checkFilter("rating.outside", g.rating.outside?.when);
  }
  const sq = g.scopeQuestion ?? g.rating?.question;
  if (!g.noOAuthApp && (!sq || qs.get(sq)?.kind !== "multi"))
    out.push("scopeQuestion (or rating.question) must name a multi-choice question");
  for (const r of g.invalid) checkFilter("invalid", r.when);
  checkFilter("launch.noneWhen", g.launch.noneWhen);
  if (!qs.has(g.launch.as.question)) out.push("launch.as.question");
  for (const f of g.noOAuthApp && !g.oauthVersion ? ["appName"] : ["appName", "redirectUri"])
    if (!g.fields.some((x) => x.id === f)) out.push(`field ${f} is required`);
  const drafts = new Set(g.drafts.map((d) => d.key));
  for (const p of g.prerequisites) checkFilter(`prerequisite ${p.id}`, p.when);
  for (const ph of g.phases)
    for (const st of ph.steps) {
      checkFilter(`step ${st.id}`, st.when);
      for (const a of st.artifacts) if (a !== "code" && !drafts.has(a)) out.push(`step ${st.id}: no draft "${a}"`);
    }
  return out;
}
