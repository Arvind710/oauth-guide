import type { Claim, Guide, Step } from "@/lib/schema/guide";
import { LabGuide, labGuideProblems, type LabOwner, type LabStep, type OAuthSpec } from "@/lib/schema/guide-v2";
import { withStop } from "@/lib/lab/stop";
import { CONSOLE_FORM, NOT_AGENT, PICK_SCOPES, YOURS_ONLY } from "./owner-rule";
import { priorFor } from "./priors";
import type { ComposeOutput, ComposeStep } from "./types";

/**
 * A checked v1 guide as a timeline guide (A37). Pure code: the compose pass,
 * when present, adds instructions, times and OAuth details; without it the
 * guide still converts, with thinner steps and every time marked as an
 * estimate. Composio content is left out, as on library guides.
 */

const OWNER: Record<Step["owner"], LabOwner> = {
  agent: "your-agent",
  developer: "you-only",
  provider: "provider",
  customer_admin: "customer-admin",
};

/** Default hands-on minutes when nothing better is known, by owner. */
const DEFAULT_MIN: Record<LabOwner, [number, number]> = {
  "done-for-you": [0, 1],
  "your-agent": [5, 15],
  "you-only": [5, 20],
  provider: [0, 0],
  "customer-admin": [5, 30],
};

/** What the default range assumes, by owner (said in the step's time basis). */
const DEFAULT_WHY: Record<LabOwner, string> = {
  "done-for-you": "this guide does for you",
  "your-agent": "an agent does in a console form",
  "you-only": "you do yourself, such as a form, a decision or a click-through",
  provider: "the provider does (its waiting time is shown separately)",
  "customer-admin": "a customer's admin does, once they act",
};

const AUDIENCE_LABEL = {
  testing: { label: "Just me and a few testers", launch: "to your testers" },
  private: { label: "People in my own organisation", launch: "to your organisation" },
  public: { label: "Anyone (a public launch)", launch: "publicly" },
} as const;

const mentionsComposio = (x: unknown) => /composio/i.test(JSON.stringify(x));
const stepId = (raw: string) =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "step";
const firstSentence = (t: string) => (t.match(/^[^.!?]*[.!?]/)?.[0] ?? t).trim();
/**
 * The map's label when compose didn't write one: the whole title if it fits on
 * a map card (two short lines), else as many words as fit, not ending on a
 * filler word ("Accept the Joint" → "Accept the Joint Developer Agreement" fits).
 */
const FILLER = /^(a|an|the|on|to|for|with|of|and|or|any|new|your|in|by|from|whether|if|after|before)$/i;
const SHORT_MAX = 40;
function shortOf(title: string): string {
  const clean = title.replace(/\s*\([^)]*\)/g, "").trim();
  if (clean.length <= SHORT_MAX) return clean;
  const words: string[] = [];
  for (const w of clean.split(/\s+/)) {
    if ([...words, w].join(" ").length > SHORT_MAX - 4) break;
    words.push(w);
  }
  while (words.length > 1 && FILLER.test(words.at(-1)!.replace(/[^a-z]/gi, ""))) words.pop();
  return words.join(" ").replace(/[,;:]$/, "");
}

function effortOf([, hi]: [number, number]): LabStep["effort"] {
  if (hi === 0) return "none";
  if (hi <= 15) return "low";
  if (hi <= 60) return "medium";
  return "high";
}

/** Every claim in the v1 guide, by ID (Composio claims excluded). */
function claimIndex(g: Guide): Map<string, Claim> {
  const out = new Map<string, Claim>();
  (function walk(o: unknown) {
    if (Array.isArray(o)) return o.forEach(walk);
    if (o && typeof o === "object") {
      const c = o as Partial<Claim>;
      if (c.id && c.text && c.tag && c.sources) {
        if (!mentionsComposio(c)) out.set(c.id, c as Claim);
        return;
      }
      Object.values(o).forEach(walk);
    }
  })({ ...g.sections, composio: undefined });
  return out;
}

/** Text a URL must appear in to be used for generated code: claims, their quotes and sources, and the probes. */
function evidenceText(g: Guide, claims: Map<string, Claim>): string {
  const parts: string[] = [];
  for (const c of claims.values()) {
    parts.push(c.text);
    for (const s of c.sources) parts.push(s.url, s.quote);
  }
  for (const p of g.probes) parts.push(p.url, p.summary);
  return parts.join("\n");
}

const bareUrl = (u: string) => u.split("?")[0].replace(/\/$/, "");

/** Lower-case words, punctuation-free, for "does the source say this?" checks. */
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const STOPWORDS = new Set(["the", "a", "an", "and", "or", "to", "of", "in", "on", "for", "your", "you", "with", "is", "it", "that", "this", "see", "will", "be"]); // prettier-ignore

/**
 * A console path is kept only if every part of it ("Settings › Developer
 * settings › OAuth Apps") appears in the step's sources: the claims' text and
 * their verbatim quotes. Exact labels come from the provider's page, never the model.
 */
export function pathGrounded(where: string, sourceText: string): boolean {
  const text = words(sourceText);
  const parts = where
    .split(/\s*(?:›|»|>|→|\/|,)\s*/)
    .map(words)
    .filter(Boolean);
  return parts.length > 0 && parts.every((p) => text.includes(p));
}

/**
 * A console path read from the instruction itself: "Click Settings, then
 * click Developer settings, then OAuth apps." → "Settings › Developer settings
 * › OAuth apps". Used when the model left "where" empty; kept only if grounded.
 */
export function pathFromAction(text: string): string | null {
  const parts = text
    .replace(/\.$/, "")
    .split(/,?\s+then\s+|\s*›\s*/i)
    .map((p) =>
      p
        .replace(/^(in|on|from|under|open|go to|select|choose|click( on)?|navigate to)\s+/i, "")
        .replace(/^(the|your)\s+/i, "")
        .replace(/^(click( on)?|select|open|choose)\s+/i, "")
        .replace(/\s+(in|at|on|from) the (upper|lower|top|bottom|left|right|side)\b.*$/i, "")
        .replace(/\s+(page|tab|menu|section|sidebar)$/i, "")
        .replace(/["“”]/g, "")
        .trim(),
    );
  // Two or more short parts that look like labels; anything sentence-like is not a path.
  if (parts.length < 2 || parts.some((p) => !p || p.split(/\s+/).length > 4 || /[.:;,]/.test(p))) return null;
  return parts.join(" › ");
}

/** A console URL is kept only if it appears in the step's cited quotes, as given. */
export function urlGrounded(url: string, quotes: string): boolean {
  return /^https:\/\/[^\s]+$/.test(url) && quotes.includes(url.replace(/\/$/, ""));
}

/** "You should see …" is kept only if most of its words (three or more) come from the step's sources. */
export function expectGrounded(expect: string, sourceText: string): boolean {
  const text = new Set(words(sourceText).split(" "));
  const own = words(expect)
    .split(" ")
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  return own.length >= 2 && own.filter((w) => text.has(w)).length / own.length >= 0.7;
}

/** A step that creates the app or OAuth client in the provider's console. */
const CREATES_APP = /\b(create|register|new|add)\b.*\b(app|application|client|integration|connection)\b/i;

/** The OAuth block for generated code, only when both endpoints and the first call are backed by the evidence. */
function oauthFrom(
  g: Guide,
  compose: ComposeOutput | undefined,
  evidence: string,
  scoped: boolean,
): OAuthSpec | undefined {
  const o = compose?.oauth;
  if (!o?.authorize || !o.token) return undefined;
  const seen = (u: string) => /^https:\/\/\S+$/.test(u) && evidence.includes(bareUrl(u));
  if (![o.authorize, o.token].every(seen)) return undefined;
  // The first call is optional: without a grounded URL the code stops after the token exchange.
  const fc = o.firstCall && seen(o.firstCall.url) && o.firstCall.fields.length > 0 ? o.firstCall : undefined;
  const stem = stepId(g.slug.split("~")[0]);
  return {
    authorize: bareUrl(o.authorize),
    token: bareUrl(o.token),
    envPrefix:
      stem
        .toUpperCase()
        .replace(/-/g, "_")
        .replace(/^[^A-Z]+/, "") || "APP",
    filename: `${stem}-oauth`,
    scopePrefix: "",
    scopeSeparator: o.scopeSeparator ?? " ",
    scopeParam: scoped,
    scopeNote: "",
    pkce: o.pkce ?? false,
    clientAuth: o.clientAuth ?? "body",
    tokenFormat: "form",
    tokenAcceptJson: true,
    // Not every provider returns scope or expires_in; the generated code mustn't depend on them.
    grantedScope: false,
    refresh: o.refresh ?? false,
    expiresIn: false,
    accessTokenLife: "the time the token response states",
    redirectLabel: "the redirect URI registered with your app",
    errorsWith200: false,
    authParams: [],
    tokenParams: {},
    callbackHmac: false,
    callbackShop: false,
    firstCall: fc && {
      method: fc.method,
      url: fc.url,
      label: fc.label,
      authHeader: "Authorization",
      headers: {},
      fields: fc.fields,
    },
  };
}

interface Source {
  id: string;
  title: string;
  owner: LabOwner;
  claims: Claim[];
  actions: string[];
  link?: string;
  estTime?: Claim;
}

/** A readable label from a scope string when no task label was written: "gmail.readonly" → "Gmail readonly". */
export function scopeLabel(scope: string): string {
  const tail = scope.replace(/\/+$/, "").split(/[/:]/).filter(Boolean).at(-1) ?? scope;
  const words = tail
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[._\-\s]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
  const text = words.join(" ") || scope;
  return text[0].toUpperCase() + text.slice(1);
}

export function toTimeline(g: Guide, compose?: ComposeOutput, why: string[] = []): LabGuide | null {
  if (g.pattern === "NOT_OAUTH2") return noOAuthTimeline(g, why);
  const claims = claimIndex(g);
  const evidence = evidenceText(g, claims);
  const s = g.sections;
  const product = g.resolved.product;
  const provider = g.resolved.provider;
  const date = g.meta.generatedAt.slice(0, 10);
  const byCompose = new Map((compose?.steps ?? []).map((c) => [c.id, c]));
  const known = (ids: string[]) => ids.filter((id) => claims.has(id));
  const used = new Set<string>();

  // Audience question: the stages the guide covers; blocked ones become invalid answers.
  const stages = s.verdict.byStage.filter((v) => v.stage in AUDIENCE_LABEL);
  if (stages.length === 0) return (void why.push("no audience stages"), null);
  const blocked = stages.filter((v) => v.difficulty === "blocked");
  const open = stages.filter((v) => v.difficulty !== "blocked").map((v) => v.stage);
  const preferred = [g.inputs.audience, "public", "private", "testing"].find(
    (x): x is (typeof open)[number] => !!x && open.includes(x as (typeof open)[number]),
  );
  const defaultAudience = preferred ?? stages[0].stage;

  // Scopes question: the guide's scope list (one placeholder option when it names none).
  const tiers = s.scopes.tiers.filter((t) => !mentionsComposio(t));
  const scoped = tiers.some((t) => /^\S+$/.test(t.scope));
  const tasks = new Map(
    (compose?.scopeTasks ?? [])
      .filter(
        (x) =>
          x.task.trim().length > 0 &&
          x.task.length <= 48 &&
          !/\d/.test(x.task) &&
          // No scope string in the label: it's shown underneath already.
          !new RegExp(`(^|[^\\w])${x.scope.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}($|[^\\w])`).test(x.task),
      )
      .map((x) => [x.scope, x.task.trim()]),
  );
  // The provider's own page for the scopes, from the first officially sourced scope claim.
  const scopeDocs = tiers.find((t) => t.claim.tag === "S" && t.claim.sources[0])?.claim.sources[0].url;
  const scopeOptions = tiers.length
    ? tiers.map((t) => ({
        value: t.scope,
        label: tasks.get(t.scope) ?? scopeLabel(t.scope),
        detail: t.tier !== "unknown" ? `${t.scope} · ${t.tier}` : t.scope,
        ...(claims.has(t.claim.id) ? { claimId: t.claim.id } : {}),
      }))
    : [{ value: "default", label: "The access this guide describes" }];

  // Steps, phase by phase.
  const fromStep = (st: Step): Source => ({
    id: st.id,
    title: st.title,
    owner: OWNER[st.owner],
    claims: [...st.claims, ...(st.checklist ?? []).map((c) => c.claim), ...(st.estTime ? [st.estTime] : [])],
    actions: (st.checklist ?? []).map((c) => c.item),
    link: st.officialLink,
    estTime: st.estTime,
  });
  const v1Steps = s.steps.filter((st) => !mentionsComposio({ title: st.title, id: st.id }));
  const setup = v1Steps.filter((st) => st.stage === "testing");
  const launch = v1Steps.filter((st) => st.stage === "private" || st.stage === "public");

  // Known problems attach to the first step with the same journey state, else the last setup step.
  const pitfallsFor = new Map<string, LabStep["pitfalls"]>();
  const pitfallClaims = new Map<string, Claim[]>();
  for (const b of s.blockers) {
    if (mentionsComposio(b)) continue;
    const at = v1Steps.find((st) => st.journeyState === b.journeyState) ?? setup.at(-1) ?? v1Steps[0];
    if (!at) continue;
    const ids = known([b.cause.id, ...b.recovery.map((r) => r.id)]);
    pitfallsFor.set(at.id, [
      ...(pitfallsFor.get(at.id) ?? []),
      {
        what: b.title,
        ...(b.cause.errorStrings?.[0] ? { error: b.cause.errorStrings[0] } : {}),
        fix: b.recovery.map((r) => r.text).join(" ") || b.cause.text,
        claimIds: ids,
        // Compose says which problems stop you until someone else acts (blockers) and which you fix
        // yourself (pitfalls). Without its answer, everything in the blockers section counts as a blocker.
        blocker: compose?.problems?.find((p) => p.title === b.title)?.blocker ?? true,
      },
    ]);
    pitfallClaims.set(at.id, [...(pitfallClaims.get(at.id) ?? []), b.cause, ...b.recovery]);
  }

  const waitFor = (st: Step | undefined): [number, number] | undefined => {
    if (!st || st.owner !== "provider") return undefined;
    const v = s.verdict.byStage.find((x) => x.stage === st.stage);
    if (!v || v.wait.unknown || v.wait.lowDays === undefined || v.wait.highDays === undefined) return undefined;
    return [v.wait.lowDays, v.wait.highDays];
  };

  function build(src: Source, extra: { when?: LabStep["when"]; v1?: Step; artifacts?: string[] } = {}): LabStep {
    const c: ComposeStep | undefined = byCompose.get(src.id);
    const id = stepId(src.id);
    // Time: a cited claim that states the numbers, else a labelled estimate.
    // Time, best first: a cited claim that states it; our measured range for the same kind of step
    // in another console (plan 1b); compose's labelled estimate; the default for the owner.
    let activeMin = DEFAULT_MIN[src.owner];
    let basis = `Estimate, not measured: no source gives a time, so this is our usual range for a step ${DEFAULT_WHY[src.owner]}.`;
    const prior = priorFor(src.title, src.owner);
    const composed =
      c && c.minutesLow !== null && c.minutesHigh !== null && c.minutesHigh >= c.minutesLow && c.minutesLow >= 0
        ? ([c.minutesLow, c.minutesHigh] as [number, number])
        : undefined;
    const cited = composed && c?.minutesClaimId ? claims.get(c.minutesClaimId) : undefined;
    const stated = composed && cited && composed.every((n) => n === 0 || cited.text.includes(String(n)));
    if (stated) {
      activeMin = composed;
      basis = `From the source: ${cited.text}`;
    } else if (src.id === "get-code") {
      activeMin = [5, 10];
      basis = "Estimate, as in our tested guides: copy the code and set two environment variables.";
    } else if (src.id === "first-call") {
      activeMin = [0, 1];
      basis = "Estimate, as in our tested guides: the generated code runs in seconds.";
    } else if (prior) {
      activeMin = prior.activeMin;
      basis = prior.basis;
    } else if (composed) {
      activeMin = composed;
      basis =
        `Estimate, not measured: ${c?.estimateNote ?? `no source gives a time; judged from the kind of work`}.`.replace(
          /\.\.$/,
          ".",
        );
    }
    const waitDays = waitFor(extra.v1);
    if (waitDays) {
      const v = s.verdict.byStage.find((x) => x.stage === extra.v1!.stage)!;
      basis = `${basis} Waiting: ${v.wait.claim.text}`;
    }
    const stepClaims = [
      ...src.claims,
      ...(pitfallClaims.get(src.id) ?? []),
      ...known(c?.claimIds ?? []).map((i) => claims.get(i)!),
    ]
      .filter((cl) => claims.has(cl.id) && !used.has(cl.id))
      .filter((cl, i, all) => all.findIndex((x) => x.id === cl.id) === i);
    for (const cl of stepClaims) used.add(cl.id);
    // Exact labels and "you should see" only when this step's sources say them (g1).
    const sourceText = stepClaims.flatMap((cl) => [cl.text, ...cl.sources.map((x) => x.quote)]).join("\n");
    const actions = c?.actions.length
      ? c.actions.map((a) => {
          const where = a.where ?? pathFromAction(a.do);
          return {
            do: a.do,
            ...(where && pathGrounded(where, sourceText) ? { where } : {}),
            ...(a.expect && expectGrounded(a.expect, sourceText) ? { expect: a.expect } : {}),
          };
        })
      : src.actions.map((a) => ({ do: a }));
    const quotes = stepClaims.flatMap((cl) => cl.sources.map((x) => x.quote)).join("\n");
    const goTo = c?.goTo && urlGrounded(c.goTo, quotes) ? c.goTo : null;
    const why = c?.why || (stepClaims[0] ? firstSentence(stepClaims[0].text) : src.title);
    return {
      id,
      title: src.title,
      why,
      owner: src.owner,
      ...(c?.ownerWhy ? { ownerWhy: c.ownerWhy } : {}),
      time: { activeMin, ...(waitDays ? { waitDays } : {}), basis },
      effort: effortOf(activeMin),
      ...(extra.when ? { when: extra.when } : {}),
      short: c?.short || shortOf(src.title),
      actions,
      media: [],
      pitfalls: pitfallsFor.get(src.id) ?? [],
      ...(src.owner === "your-agent"
        ? {
            agentTask: withStop(
              `${src.title}.${actions.length ? `\n\n${actions.map((a, i) => `${i + 1}. ${a.do}`).join("\n")}` : ""}`,
            ),
          }
        : {}),
      artifacts: extra.artifacts ?? [],
      links: [
        ...(goTo ? [{ label: `Open ${goTo.replace(/^https:\/\//, "").replace(/\/$/, "")}`, url: goTo }] : []),
        ...(src.link && src.link !== goTo ? [{ label: `${provider} documentation`, url: src.link }] : []),
      ],
      claims: stepClaims,
    };
  }

  const oauth = oauthFrom(g, compose, evidence, scoped);
  const adminNote = s.adminKit.note && !mentionsComposio(s.adminKit.note) ? s.adminKit.note : "";
  const drafts = adminNote
    ? [
        {
          key: "admin-note",
          title: "Note for your customer's admin",
          use: "Send it to the admin who has to approve or allow the app.",
          lang: "text" as const,
          body: adminNote,
        },
      ]
    : [];

  // The test step (first-account connection) carries the generated code.
  const testStep = setup.find((st) => st.journeyState === "S6") ?? setup.at(-1);

  // Every tested guide has a step for copying the client ID and secret. When the draft has none
  // but its claims say where they appear, add it after the step that creates the app or client,
  // citing those claims (never without a source).
  const hasCopy = v1Steps.some((st) => /\b(secret|client id|credentials?)\b/i.test(st.title));
  // Only claims that say where the ID or secret appears or how to get it, not ones that merely name them.
  const secretClaims = [...claims.values()].filter(
    (c) =>
      /\bclient[ _]secret\b|\bclient[ _]id\b/i.test(c.text) &&
      /\b(copy|copied|shown|show|appears?|displayed|generate[sd]?|reveal|view)\b/i.test(c.text) &&
      // Not production keys (a launch step) and not error reports (known problems).
      !/\bproduction\b|\berror\b|invalid_|\bfail/i.test(c.text) &&
      // Nor a claim that the sources are silent on it.
      !/\b(do(es)? not|don't|doesn't) (describe|say|show|mention)|not (described|stated|documented)|\bunknown\b/i.test(
        c.text,
      ),
  );
  const creates = [...setup].reverse().find((st) => CREATES_APP.test(st.title));
  const copyStep: Source | undefined =
    !hasCopy && creates && secretClaims.length
      ? {
          id: "copy-credentials",
          title: secretClaims.some((c) => /secret/i.test(c.text))
            ? "Copy the client ID and secret"
            : "Copy the client ID",
          owner: "you-only",
          claims: secretClaims.slice(0, 3),
          actions: [
            "Copy the client ID, and the secret if there is one, into your app's environment (never into code or chat). Some consoles show the secret only once.",
          ],
        }
      : undefined;
  // Every OAuth app needs its redirect URL registered in the console, and it is the step a browser
  // agent most often does. Drafts used to word it as a Composio step, which generated guides drop.
  // When no setup step covers it but a claim says where the setting is, add it (never without a source).
  const hasRedirect = setup.some((st) => /\b(redirect|callback)\b/i.test(st.title));
  const redirectClaims = [...claims.values()].filter(
    (c) =>
      /\b(redirect|callback) (url|uri)s?\b/i.test(c.text) &&
      /\b(add|enter|register|set|configure|field|section|tab|page|settings|under|list)\b/i.test(c.text) &&
      !/composio|\berror\b|mismatch|invalid_|\bfail|\bhttps?:\/\/localhost/i.test(c.text) &&
      !/\b(do(es)? not|don't|doesn't) (describe|say|show|mention)|not (described|stated|documented)|\bunknown\b/i.test(
        c.text,
      ),
  );
  // When the create step's own sources say the redirect URL goes in that form, it is part of creating
  // the app (as in GitHub's tested guide), not a step of its own.
  const inCreateForm = !!creates?.claims.some((c) => /\b(redirect|callback)\b/i.test(c.text));
  const createIds = new Set(creates?.claims.map((c) => c.id) ?? []);
  // Nor claims describing the create form itself ("New OAuth App, then fill … the callback URL").
  // Fixes for known problems stay with the problem.
  const problemIds = new Set(s.blockers.flatMap((b) => [b.cause, ...b.recovery].map((c) => c.id)));
  const ownRedirectClaims = redirectClaims.filter(
    (c) =>
      !createIds.has(c.id) &&
      !problemIds.has(c.id) &&
      !/\b(new|create|register)\b[^.]*\b(app|application|integration|client)\b[^.]*\b(callback|redirect)\b/i.test(
        c.text,
      ),
  );
  const redirectStep: Source | undefined =
    !hasRedirect && !inCreateForm && creates && ownRedirectClaims.length
      ? {
          id: "add-redirect",
          title: "Add your redirect URL in the console",
          owner: "your-agent",
          claims: ownRedirectClaims.slice(0, 3),
          actions: [
            "Add your redirect URL (from your details above) to the app's redirect URLs exactly as your code sends it, then save.",
          ],
        }
      : undefined;
  const phases: LabGuide["phases"] = [];
  const startNow = s.startNow.filter((x) => !mentionsComposio(x));
  if (startNow.length)
    phases.push({
      id: "start-now",
      kind: "parallel",
      title: "Start these now",
      summary: "They take calendar time, so start them alongside the setup.",
      steps: startNow.map((x) =>
        build({
          id: x.id,
          title: x.item,
          owner: OWNER[x.owner],
          claims: [...x.claims, ...(x.leadTime ? [x.leadTime] : [])],
          actions: [],
        }),
      ),
    });
  if (setup.length)
    phases.push({
      id: "setup",
      kind: "core",
      title: "Set up the app and connect your first account",
      summary: `Register the OAuth app with ${provider} and get a first working connection.`,
      // As in the tested guides, the page writes the OAuth code (done for you) just before the
      // developer connects a first account with it.
      steps: setup.flatMap((st) =>
        st === creates && (copyStep || redirectStep)
          ? (() => {
              // Built first so they take the claims on where the credentials and the redirect setting
              // appear (a claim sits on one step).
              const copy = copyStep && build(copyStep);
              const redirect = redirectStep && build(redirectStep);
              const created = build(fromStep(st), { v1: st });
              return [created, ...[copy, redirect].filter((x): x is LabStep => !!x && x.claims.length > 0)];
            })()
          : st === testStep && oauth
            ? [
                build(
                  {
                    id: "get-code",
                    title: "Get the OAuth code for your stack",
                    owner: "done-for-you",
                    claims: known(compose?.oauth?.claimIds ?? []).map((i) => claims.get(i)!),
                    actions: [
                      "Pick your stack below and copy the code. It reads the client ID and secret from your environment, sends the user to the consent screen, exchanges the code for tokens and makes a first API call.",
                    ],
                  },
                  { artifacts: ["code"] },
                ),
                build(fromStep(st), { v1: st }),
                // The code exchanges the code for tokens and makes the first call once the developer has
                // signed in: only when that call is grounded in the evidence.
                ...(oauth.firstCall
                  ? [
                      build({
                        id: "first-call",
                        title: `Exchange the code${oauth.refresh ? ", refresh" : ""} and make the first API call`,
                        owner: "done-for-you",
                        claims: [],
                        actions: [
                          `The code from the step before swaps the authorization code for tokens${oauth.refresh ? ", refreshes them when they expire" : ""} and calls ${oauth.firstCall.label || oauth.firstCall.url}. Check that it prints a result, not an error.`,
                        ],
                      }),
                    ]
                  : []),
              ]
            : [build(fromStep(st), { v1: st })],
      ),
    });
  if (launch.length)
    phases.push({
      id: "launch",
      kind: "launch",
      title: "Launch",
      summary: "What it takes to let people beyond your testers connect.",
      steps: launch.map((st) =>
        build(fromStep(st), {
          v1: st,
          when: { audience: st.stage === "private" ? ["private", "public"] : ["public"] },
          artifacts: st.owner === "customer_admin" && drafts.length ? ["admin-note"] : [],
        }),
      ),
    });
  const after = s.afterApproval.filter((x) => !mentionsComposio(x));
  if (after.length)
    phases.push({
      id: "ongoing",
      kind: "ongoing",
      title: "Run it in production",
      summary: "What keeps the app approved and working after launch.",
      steps: after.map((x, i) =>
        build(
          {
            id: `after-${i + 1}`,
            title: x.obligation,
            owner: "you-only",
            claims: x.claims,
            actions: x.recurrence ? [`Repeat: ${x.recurrence}`] : [],
          },
          { when: { audience: ["private", "public"] } },
        ),
      ),
    });
  if (phases.length === 0) return (void why.push("no steps"), null);

  const firstSetup = phases.find((p) => p.id === "setup")?.steps[0];
  const mcpProbe = g.probes.find((p) => p.mcp);
  const mcp = mcpProbe?.mcp
    ? {
        server: mcpProbe.mcp.server,
        registrationEndpoint: mcpProbe.mcp.registrationEndpoint,
        scopes: mcpProbe.mcp.scopes,
        source: mcpProbe.url,
        checkedOn: mcpProbe.at.slice(0, 10),
      }
    : undefined;
  const candidate = {
    ...(mcp ? { mcp } : {}),
    schemaVersion: "lab-2" as const,
    slug: g.slug,
    product,
    provider,
    ...(g.resolved.devDomain && g.resolved.devDomain !== "unknown" ? { domain: g.resolved.devDomain } : {}),
    lastReviewed: date,
    headline: compose?.headline || `Let your users connect their ${product} to your app`,
    tagline:
      compose?.tagline ||
      `Set up your own ${provider} OAuth app, make your first connection, and see what launch takes.`,
    intro:
      compose?.intro ||
      `Researched from ${provider}'s documentation and developer reports on ${date}, then checked claim by claim; not tested by hand. Answer the questions below and the page keeps only the steps you need.`,
    prerequisites: [
      {
        id: "account",
        need: `A ${provider} account that can register apps`,
        why: "You register the OAuth app with it.",
        ...(firstSetup ? { stepId: firstSetup.id } : {}),
      },
    ],
    testedHandsOn: false,
    ...(compose?.problems?.length ? { problemsSorted: true } : {}),
    questions: [
      {
        id: "audience",
        label: "Who will connect?",
        kind: "single" as const,
        options: stages.map((v) => ({ value: v.stage, label: AUDIENCE_LABEL[v.stage].label })),
        default: [defaultAudience],
      },
      {
        id: "scopes",
        label: `What does your agent need to do with ${product}?`,
        hint: "Each choice is an OAuth scope your app asks for. Pick the fewest you need: broader scopes can mean a stricter review.",
        ...(scopeDocs ? { link: { label: `All ${provider} scopes`, url: scopeDocs } } : {}),
        kind: "multi" as const,
        options: scopeOptions,
        default: [scopeOptions[0].value],
      },
    ],
    scopeQuestion: "scopes",
    invalid: blocked.map((v) => ({
      when: { audience: [v.stage] },
      reason: v.blockedWayOut?.text ?? v.difficultyReason,
    })),
    launch: {
      noneWhen: { audience: ["testing"] },
      none: { value: "Nothing to launch", note: "you and your testers can connect once the app works" },
      as: {
        question: "audience",
        labels: Object.fromEntries(stages.map((v) => [v.stage, AUDIENCE_LABEL[v.stage].launch])),
      },
    },
    fields: [
      { id: "appName", label: "App name", default: "Acme Agent", wide: false },
      { id: "redirectUri", label: "Redirect URI", default: "http://localhost:8787/oauth/callback", wide: true },
    ],
    ...(oauth ? { oauth } : {}),
    drafts,
    phases,
  };
  if (mentionsComposio(candidate)) return (void why.push("mentions Composio"), null);
  const parsed = LabGuide.safeParse(candidate);
  if (!parsed.success) {
    why.push(...parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "guide"}: ${i.message}`));
    return null;
  }
  const problems = labGuideProblems(parsed.data);
  if (problems.length) return (void why.push(...problems), null);
  return ownerRules(parsed.data);
}

/**
 * Owners a draft can't override, applied to every generated timeline: new ones here, stored ones
 * when read (lib/guides.ts), so a rule fixed later reaches guides written before it.
 * - Deciding which scopes to request is done on the page when it offers scope options to tick.
 * - Signing in, approving consent or testing with your own account is yours: an agent never
 *   clicks Allow on your behalf.
 * Tested guides are left as written.
 */
const withoutAgentTask = (st: LabStep): LabStep => {
  const out = { ...st };
  delete out.agentTask;
  return out;
};

export function ownerRules(t: LabGuide): LabGuide {
  if (t.testedHandsOn) return t;
  const sq = t.questions.find((q) => q.id === t.scopeQuestion);
  const scoped = !!sq?.options.some((o) => /^\S+$/.test(o.value) && o.value !== "default");
  return {
    ...t,
    phases: t.phases.map((p) => ({
      ...p,
      steps: p.steps.map((st): LabStep => {
        if (scoped && (st.owner === "you-only" || st.owner === "your-agent") && PICK_SCOPES.test(st.title)) {
          return {
            ...withoutAgentTask(st),
            owner: "done-for-you",
            ownerWhy: "You tick the scopes in this guide's question; the list is written for you.",
            time: {
              ...st.time,
              activeMin: [1, 2],
              basis:
                "Estimate, as in our tested guides: ticking options in this guide; the scope list is written for you.",
            },
            effort: effortOf([1, 2]),
          };
        }
        if (
          st.owner === "you-only" &&
          CONSOLE_FORM.test(st.title) &&
          // The title decides, as on the run view's cards: actions often mention a later step
          // (installing, a CLI login), and the agent's task already stops before those.
          !NOT_AGENT.test(st.title)
        ) {
          return {
            ...st,
            owner: "your-agent",
            ownerWhy:
              "A browser agent signed in to your console can fill this form; you check it and click any button that accepts terms.",
            agentTask: withStop(
              `${st.title}.${st.actions.length ? `\n\n${st.actions.map((a, i) => `${i + 1}. ${a.do}`).join("\n")}` : ""}`,
            ),
          };
        }
        if (st.owner === "your-agent" && YOURS_ONLY.test(st.title)) {
          return {
            ...withoutAgentTask(st),
            owner: "you-only",
            ownerWhy: "Signing in and approving consent are yours; an agent never clicks Allow for you.",
          };
        }
        return st;
      }),
    })),
  };
}

/** Why a conversion failed, for logs and tests (null when it succeeds). */
export function toTimelineProblems(g: Guide, compose?: ComposeOutput): string[] {
  const why: string[] = [];
  toTimeline(g, compose, why);
  return why;
}

const CREDENTIAL: Record<Guide["resolved"]["authType"], string> = {
  oauth2: "an OAuth token",
  oauth1: "a consumer key and secret",
  api_key: "API keys",
  basic: "basic authentication",
  other: "a non-OAuth credential",
};

/**
 * The timeline for an app that doesn't offer OAuth 2.0 to third-party apps (EC-B03): the same page
 * format as every guide, with the steps that replace an OAuth app (get a credential, make a first
 * call, have each user bring their own) and, when the probe found one, the provider's MCP server.
 * Guides stored before 2026-12-07 said "which Composio stores…": that clause is dropped.
 */
function noOAuthTimeline(g: Guide, why: string[]): LabGuide | null {
  const product = g.resolved.product;
  const provider = g.resolved.provider;
  const date = g.meta.generatedAt.slice(0, 10);
  const cred = CREDENTIAL[g.resolved.authType];
  const clean = (c: Claim): Claim => ({
    ...c,
    text: c.text.replace(/,? which Composio stores in a connected account/i, "").replace(/\s+\./g, "."),
  });
  const all = g.sections.needOwnApp.claims.map(clean).filter((c) => !mentionsComposio(c));
  const of = (...prefixes: string[]) => all.filter((c) => prefixes.some((p) => c.id.startsWith(p)));
  const auth = of("auth-method", "auth-type");
  const other = of("other-oauth");
  const getCred = of("get-credential");
  const call = of("first-call");
  const register = of("register-app");
  const review = of("review");
  if (auth.length === 0) return (void why.push("no claim on how the app authenticates"), null);
  const oauth1 = g.resolved.authType === "oauth1";
  const time = (lo: number, hi: number, basis: string) => ({ activeMin: [lo, hi] as [number, number], basis });
  const step = (
    x: Omit<LabStep, "short" | "effort" | "media" | "pitfalls" | "artifacts" | "links" | "actions"> & Partial<LabStep>,
  ): LabStep => ({
    short: shortOf(x.title),
    effort: effortOf(x.time.activeMin),
    media: [],
    pitfalls: [],
    artifacts: [],
    links: [],
    actions: [],
    ...x,
  });
  const oauth1Steps: LabStep[] = [
    step({
      id: "register-app",
      title: `Register an app in ${provider}'s developer console`,
      short: "Register your app",
      why: `${product} uses OAuth 1.0a: your app still needs its own registration, which gives it a consumer key and secret.`,
      owner: "your-agent",
      ownerWhy:
        "A browser agent signed in to your console can fill this form; you sign in, accept any terms and copy the secret yourself.",
      time: time(5, 15, "Estimate: one registration form; not measured for this provider."),
      actions: [
        {
          do: "Register a new app with the app name and callback URL from Your app's details, where the sources below say.",
        },
      ],
      agentTask: withStop(
        `In ${provider}'s developer console, register a new app for OAuth 1.0a with the name and callback URL I give you:\n${(register.length ? register : auth.slice(0, 1)).map((c) => `- ${c.text}`).join("\n")}`,
      ),
      claims: register.length ? register : auth.slice(0, 1),
    }),
    step({
      id: "copy-keys",
      title: "Copy the consumer key and secret into your app's environment",
      short: "Copy the key and secret",
      why: "Your app signs every OAuth 1.0a request with them.",
      owner: "you-only",
      ownerWhy: "It's a secret: copy it yourself, never through chat.",
      time: time(2, 5, "Estimate: copy two values; not measured for this provider."),
      actions: [{ do: "Copy both values from the app's page into your app's environment, never into code or chat." }],
      claims: getCred,
    }),
    step({
      id: "first-call",
      title: "Run the OAuth 1.0a sign-in once and make a first call",
      short: "Sign in and first call",
      why: "Proves the keys and callback URL work before you build on them.",
      owner: "your-agent",
      ownerWhy:
        "A coding agent can write the three-legged flow with a maintained OAuth 1.0a library; you approve it in the browser.",
      time: time(15, 45, "Estimate: request token, approval, access token, one call; not measured for this provider."),
      actions: [
        {
          do: "Get a request token, send yourself to the approval page, swap the approved token for an access token, then make one signed call.",
        },
      ],
      agentTask: withStop(
        `Using a maintained OAuth 1.0a library and the consumer key and secret from my environment (never print them), write and run ${product}'s three-legged OAuth 1.0a flow once and make one signed API call. Stop at the approval page and let me approve.${call.length ? `\n${call.map((c) => `- ${c.text}`).join("\n")}` : ""}`,
      ),
      claims: call,
    }),
  ];
  const steps: LabStep[] = [
    step({
      id: "get-credential",
      title: `Get ${cred} from your ${product} account to test with`,
      short: `Get ${cred} to test with`,
      why: `${product} has no OAuth app to register: each account uses its own credential.`,
      owner: "you-only",
      ownerWhy: "It's a secret: create or copy it yourself, never through chat.",
      time: time(2, 5, "Estimate: one settings page; not measured for this provider."),
      actions: [
        {
          do: "Create or copy the credential where the sources below say, and keep it in your app's environment, never in code or chat.",
        },
      ],
      claims: getCred.length ? getCred : auth.slice(0, 1),
    }),
  ];
  if (call.length)
    steps.push(
      step({
        id: "first-call",
        title: "Make a first API call with it",
        short: "First API call",
        why: "Proves the credential works before you build on it.",
        owner: "your-agent",
        ownerWhy: "A coding agent can write and run the request; you supply the credential through your environment.",
        time: time(5, 15, "Estimate: one test request; not measured for this provider."),
        actions: [{ do: "Send the request the sources below describe, with the credential from your environment." }],
        agentTask: withStop(
          `Write and run one test request to ${product}'s API, reading the credential from my environment (never print it):\n${call.map((c) => `- ${c.text}`).join("\n")}`,
        ),
        claims: call,
      }),
    );
  const oauth1Users = step({
    id: "users-approve",
    title: review.length
      ? `Check whether ${provider} reviews apps before the public can use them`
      : `Ask ${provider} whether apps are reviewed before a public launch`,
    short: review.length ? "Check app review" : "Ask about review",
    why: review.length
      ? "Some OAuth 1.0a apps need the provider's approval before other people can authorise them."
      : "The docs read for this guide say nothing about reviewing OAuth 1.0a apps.",
    owner: "you-only",
    ownerWhy: "Submissions and messages to the provider are yours.",
    time: time(5, 30, "Estimate: read the rules or send one question; not measured."),
    when: { audience: ["private", "public"] },
    actions: [
      {
        do: review.length
          ? "Read the review rules in the sources below before inviting other people."
          : `Before inviting other people, ask ${provider}'s developer support whether your app needs approval.`,
      },
    ],
    claims: [...review, ...auth, ...other],
  });
  const usersStep = step({
    id: "users-credentials",
    title: `Have each user connect with their own ${cred}`,
    short: "Users bring their own credential",
    why: "Without OAuth, your agent acts for a user only with the credential that user gives it.",
    owner: "you-only",
    ownerWhy: "It's a product decision: how your app asks for, stores and rotates each user's credential.",
    time: time(30, 120, "Estimate: a settings form and secure storage in your app; not measured."),
    when: { audience: ["private", "public"] },
    actions: [
      {
        do: "Add a place in your app where each user pastes their credential; store it encrypted and let them revoke it.",
      },
    ],
    claims: [...auth, ...other],
  });
  const mcpProbe = g.probes.find((p) => p.mcp);
  const mcp = mcpProbe?.mcp
    ? {
        server: mcpProbe.mcp.server,
        registrationEndpoint: mcpProbe.mcp.registrationEndpoint,
        scopes: mcpProbe.mcp.scopes,
        source: mcpProbe.url,
        checkedOn: mcpProbe.at.slice(0, 10),
      }
    : undefined;
  const stages = ["testing", "private", "public"] as const;
  const candidate = {
    ...(mcp ? { mcp } : {}),
    schemaVersion: "lab-2" as const,
    slug: g.slug,
    product,
    provider,
    lastReviewed: date,
    noOAuthApp: true,
    ...(oauth1 ? { oauthVersion: "1.0a" as const } : {}),
    headline: oauth1 ? `${product}: register an OAuth 1.0a app` : `${product}: no OAuth app to register`,
    tagline: oauth1
      ? `${product} uses OAuth 1.0a, the older version: you register an app for a consumer key and secret, and each user approves it once.`
      : mcp
        ? `Your agent can connect through ${product}'s MCP server, which handles OAuth itself, or use ${cred} on ${product}'s API.`
        : `${product} uses ${cred}, so there is no OAuth app to create or get approved.`,
    intro: `Researched from ${provider}'s documentation on ${date} and checked claim by claim; not tested by hand. ${
      oauth1
        ? `${product} offers OAuth 1.0a, not OAuth 2.0: the steps are like an OAuth 2.0 app's, but requests are signed with a consumer key and secret.`
        : `${product} doesn't offer OAuth to third-party apps for its API, so these steps replace the usual OAuth app.`
    }`,
    prerequisites: [
      {
        id: "account",
        need: `A ${product} account`,
        why: "To get a credential and test a call.",
        stepId: oauth1 ? "register-app" : "get-credential",
      },
    ],
    testedHandsOn: false,
    questions: [
      {
        id: "audience",
        label: "Who will connect?",
        kind: "single" as const,
        options: stages.map((v) => ({ value: v, label: AUDIENCE_LABEL[v].label })),
        default: ["public"],
      },
    ],
    invalid: [],
    launch: {
      noneWhen: { audience: [...stages] },
      none: oauth1
        ? {
            value: "OAuth 1.0a app",
            note: review.length ? "check the review rules before a public launch" : "no review found in the docs read",
          }
        : { value: "No OAuth app", note: "nothing to register or get approved" },
      as: { question: "audience", labels: Object.fromEntries(stages.map((v) => [v, AUDIENCE_LABEL[v].launch])) },
    },
    fields: [
      { id: "appName", label: "App name", default: "Acme Agent", wide: false },
      ...(oauth1
        ? [
            {
              id: "redirectUri",
              label: `Callback URL (where ${provider} sends users back to your app)`,
              default: "http://localhost:8787/oauth/callback",
              wide: false,
            },
          ]
        : []),
    ],
    drafts: [],
    phases: [
      {
        id: "setup",
        kind: "core" as const,
        title: oauth1 ? "Register your OAuth 1.0a app" : "Connect without an OAuth app",
        summary: oauth1
          ? `Register, copy the keys and sign one call to ${product}.`
          : `What replaces the OAuth app for ${product}.`,
        steps: oauth1 ? oauth1Steps : steps,
      },
      {
        id: "launch",
        kind: "launch" as const,
        title: "Let your users connect",
        summary: oauth1
          ? "Each user approves your app once on the provider's page."
          : "Other people connect with their own credential; there is nothing to get approved.",
        steps: [oauth1 ? oauth1Users : usersStep],
      },
    ],
  };
  if (mentionsComposio(candidate)) return (void why.push("mentions Composio"), null);
  const parsed = LabGuide.safeParse(candidate);
  if (!parsed.success)
    return (
      void why.push(`schema: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`),
      null
    );
  const problems = labGuideProblems(parsed.data);
  if (problems.length) return (void why.push(...problems), null);
  return parsed.data;
}

/**
 * Generated guides can carry the same task twice: the draft lists slow items to start now and,
 * separately, the steps, and the compose pass rewrites without comparing them (HubSpot had
 * "Verify your company domain" as steps 1, 3 and 12). Steps whose titles share their words
 * (overlap coefficient ≥ 0.8, at least two content words; "Prepare for owner approval" and "Get owner approval" stay apart) and that cite the same source page are
 * one task: the earliest stays, with the others' claims, problems and links added, and it shows
 * whenever any of them would. Tested guides are left as written.
 */
const STOP = new Set(
  "the a an and or to of for in on with your you if want from into by at it its this that then their them our use using".split(
    " ",
  ),
);
const titleWords = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
const pageOf = (u: string) => {
  try {
    const x = new URL(u);
    return (x.host + x.pathname).replace(/(\.md|\/)$/, "").toLowerCase();
  } catch {
    return u;
  }
};
const pages = (st: LabStep) =>
  new Set([...st.claims.flatMap((c) => c.sources.map((s) => pageOf(s.url))), ...st.links.map((l) => pageOf(l.url))]);

function similar(x: string, y: string): boolean {
  const wa = titleWords(x);
  const wb = titleWords(y);
  const small = Math.min(wa.size, wb.size);
  if (small < 2) return x.trim().toLowerCase() === y.trim().toLowerCase();
  return [...wa].filter((w) => wb.has(w)).length / small >= 0.8;
}

export function sameTask(a: LabStep, b: LabStep): boolean {
  if (!similar(a.title, b.title) || Math.min(titleWords(a.title).size, titleWords(b.title).size) < 2) return false;
  const pb = pages(b);
  return [...pages(a)].some((p) => pb.has(p));
}

/** Shows whenever either would: no filter wins; otherwise the answers allowed per question are joined. */
function eitherWhen(a: LabStep["when"], b: LabStep["when"]): LabStep["when"] {
  if (!a || !b) return undefined;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length || keys.some((k) => !b[k])) return undefined;
  return Object.fromEntries(keys.map((k) => [k, [...new Set([...a[k], ...b[k]])]]));
}

function absorb(keep: LabStep, dup: LabStep): LabStep {
  const claimIds = new Set(keep.claims.map((c) => c.id));
  const claimTexts = new Set(keep.claims.map((c) => c.text));
  const pitfalls = new Set(keep.pitfalls.map((p) => p.what + "|" + p.fix));
  const links = new Set(keep.links.map((l) => l.url));
  const out: LabStep = {
    ...keep,
    claims: [...keep.claims, ...dup.claims.filter((c) => !claimIds.has(c.id) && !claimTexts.has(c.text))],
    pitfalls: [...keep.pitfalls, ...dup.pitfalls.filter((p) => !pitfalls.has(p.what + "|" + p.fix))],
    links: [...keep.links, ...dup.links.filter((l) => !links.has(l.url))],
    // The other step's instructions that say something new (e.g. "…and set up OAuth") come along.
    actions: [...keep.actions, ...dup.actions.filter((a) => !keep.actions.some((k) => similar(k.do, a.do)))],
  };
  // The same wait, counted once: the wider of the two when both name one.
  const w = keep.time.waitDays;
  const dw = dup.time.waitDays;
  if (dw && (!w || dw[1] > w[1]))
    out.time = {
      ...keep.time,
      waitDays: w ? [Math.max(w[0], dw[0]), dw[1]] : dw,
      basis: `${keep.time.basis} Wait: ${dup.time.basis}`,
    };
  const when = eitherWhen(keep.when, dup.when);
  if (when) out.when = when;
  else delete out.when;
  return out;
}

export function mergeDuplicateSteps(t: LabGuide): LabGuide {
  if (t.testedHandsOn) return t;
  const kept: LabStep[] = [];
  const recurring = new Set<string>();
  const phases = t.phases.map((p) => ({
    ...p,
    steps: p.steps.flatMap((st) => {
      // A recurring step after launch ("Repeat the security assessment") is not the first one.
      const i = kept.findIndex((k) => recurring.has(k.id) === (p.kind === "ongoing") && sameTask(k, st));
      if (i < 0) {
        kept.push(st);
        if (p.kind === "ongoing") recurring.add(st.id);
        return [st];
      }
      kept[i] = absorb(kept[i], st);
      return [];
    }),
  }));
  const byId = new Map(kept.map((k) => [k.id, k]));
  const merged = phases
    .map((p) => ({ ...p, steps: p.steps.map((st) => byId.get(st.id) ?? st) }))
    .filter((p) => p.steps.length > 0);
  return merged.length === t.phases.length && merged.every((p, i) => p.steps.length === t.phases[i].steps.length)
    ? t
    : { ...t, phases: merged };
}
