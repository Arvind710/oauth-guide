import { z } from "zod";
import { beginRun } from "@/lib/agent/begin-run";
import { lookupError } from "@/lib/error-lookup";
import { matchPitfall } from "@/lib/lab/help";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { applies, tierOf, validChoice } from "@/lib/lab/path";
import { DEFAULT_INPUTS, fill } from "@/lib/lab/templates";
import { listGuides, loadGuide, loadGuideVersion } from "@/lib/guides";
import { renderMarkdown } from "@/lib/render/markdown";
import { AccountType, AudienceStage } from "@/lib/schema/guide";
import { ACCOUNT_TYPES, AUDIENCES } from "@/lib/schema/guide-v2";
import { markdownUrl } from "@/lib/share";
import type { Store } from "@/lib/store";

/**
 * The MCP server's tools (A30, architecture §7): reads are open,
 * `generate_guide` follows the generation limits (A10) through `beginRun`.
 * Executors are plain functions so tests call them without HTTP.
 */
export const MCP_INSTRUCTIONS = `oauth-path publishes evidence-tagged guides on creating and getting approval for an OAuth app (review, wait, cost, blockers) so an AI agent's users can connect.
Every claim carries a tag: [T] tested hands-on, [T-probe] observed by an automated check, [S] official source, [R] reported by developers, [I] inferred, [?] unverified. Keep the tags when you quote a guide, and treat [I] and [?] as unconfirmed.
Start with list_guides or get_guide. Use find_error for a pasted OAuth error. generate_guide researches an app with no guide (about 2 minutes, rate-limited) and returns a run URL; fetch the result with get_guide when it is done.
For a step-by-step setup, get_setup_tasks returns the ordered steps for the developer's path, each with its owner. Do the steps marked your-agent; at every step marked you-only, provider or customer-admin, stop and hand back to the developer.
Never sign in, accept terms, pay, click Allow on a consent screen, read or store a client secret, or submit for provider review on the developer's behalf.`;

export const McpInputs = {
  list_guides: z.object({}),
  get_guide: z.object({
    slug: z.string().min(1).max(80).describe("Guide slug from list_guides, e.g. 'gmail' or 'github'."),
    format: z.enum(["markdown", "json"]).default("markdown"),
    version: z.string().length(26).optional().describe("A version ID for a permalink; omit for the latest."),
  }),
  find_error: z.object({ text: z.string().min(1).max(2000).describe("The OAuth error message or code, as shown.") }),
  get_setup_tasks: z.object({
    slug: z.string().min(1).max(80).describe("A timeline guide, e.g. 'gmail'."),
    account: z.enum(ACCOUNT_TYPES).default("personal").describe("The Google account that owns the project."),
    audience: z.enum(AUDIENCES).default("public").describe("testing (up to 100 users), internal, or public."),
    scopes: z.array(z.string().max(200)).max(20).optional().describe("Full scope URLs; default gmail.readonly."),
    appName: z.string().max(80).optional(),
    domain: z.string().max(120).optional(),
    supportEmail: z.string().max(120).optional(),
    redirectUri: z.string().max(300).optional(),
    stepId: z.string().max(80).optional().describe("Return only this step."),
  }),
  generate_guide: z.object({
    app: z.string().min(1).max(200).describe("The app or API name, or its developer-docs URL."),
    audience: AudienceStage.optional(),
    accountType: AccountType.optional(),
    useCase: z.string().max(300).optional(),
    dataOnServers: z.boolean().optional().describe("Will restricted user data be stored on your servers?"),
  }),
};

export interface McpEnv {
  store: Store;
  base: string;
  headers: Headers;
}

type Text = { content: { type: "text"; text: string }[]; isError?: boolean };
const text = (t: string, isError = false): Text => ({
  content: [{ type: "text", text: t }],
  ...(isError ? { isError } : {}),
});
const json = (v: unknown) => text(JSON.stringify(v, null, 2));

export async function listGuidesTool(env: McpEnv): Promise<Text> {
  const guides = await listGuides(env.store);
  return json(
    guides.map((g) => ({
      slug: g.slug,
      product: g.product,
      provider: g.provider,
      pattern: g.pattern,
      source: g.source,
      updatedAt: g.generatedAt,
      url: `${env.base}/guides/${g.slug}`,
      markdown: markdownUrl(env.base, g.slug),
    })),
  );
}

export async function getGuideTool(i: z.infer<typeof McpInputs.get_guide>, env: McpEnv): Promise<Text> {
  const loaded = i.version ? await loadGuideVersion(i.slug, i.version, env.store) : await loadGuide(i.slug, env.store);
  if (!loaded) return text(`No guide for "${i.slug}". Call list_guides, or generate_guide for a new app.`, true);
  if (i.format === "json") return json({ source: loaded.source, guide: loaded.guide });
  return text(renderMarkdown(loaded.guide, { baseUrl: env.base, source: loaded.source }));
}

export async function findErrorTool(i: z.infer<typeof McpInputs.find_error>, env: McpEnv): Promise<Text> {
  const hits = await lookupError(i.text, env.store);
  const lab = labSlugs().flatMap((slug) => {
    const g = loadLabGuide(slug)!;
    const choice = { account: "workspace" as const, audience: "public" as const, tier: "restricted" as const };
    return matchPitfall(i.text, g, choice).map((h) => ({
      product: g.product,
      error: h.error ?? h.what,
      fix: h.fix,
      exact: h.exact,
      url: `${env.base}/lab/${slug}#step-${h.stepId}`,
    }));
  });
  if (lab.length)
    return json([
      ...hits.map((h) => ({
        product: h.product,
        error: h.error,
        explanation: h.explanation,
        recovery: h.recovery,
        exact: h.exact,
        url: `${env.base}${h.href}`,
      })),
      ...lab,
    ]);
  if (!hits.length)
    return text("No guide lists that error yet. Try get_guide for the provider's guide, or generate_guide.");
  return json(
    hits.map((h) => ({
      product: h.product,
      error: h.error,
      explanation: h.explanation,
      recovery: h.recovery,
      exact: h.exact,
      url: `${env.base}${h.href}`,
    })),
  );
}

/**
 * The setup steps for one path of a timeline guide, filled with the
 * developer's details: what an agent needs to do its part and stop for
 * the developer's. No model call.
 */
export function getSetupTasksTool(i: z.infer<typeof McpInputs.get_setup_tasks>, env: Pick<McpEnv, "base">): Text {
  const g = loadLabGuide(i.slug);
  if (!g) return text(`No timeline guide for "${i.slug}". Available: ${labSlugs().join(", ")}.`, true);
  const inputs = {
    ...DEFAULT_INPUTS,
    ...(i.scopes?.length ? { scopes: i.scopes } : {}),
    ...(i.appName ? { appName: i.appName } : {}),
    ...(i.domain ? { domain: i.domain } : {}),
    ...(i.supportEmail ? { supportEmail: i.supportEmail } : {}),
    ...(i.redirectUri ? { redirectUri: i.redirectUri } : {}),
  };
  const choice = { account: i.account, audience: i.audience, tier: tierOf(g, inputs.scopes) };
  const valid = validChoice(choice);
  if (!valid.ok) return text(valid.reason, true);
  const f = (t: string) => fill(t, inputs);
  const steps = g.phases
    .flatMap((p) => p.steps.map((s) => ({ s, phase: p.title })))
    .filter(({ s }) => applies(s.when, choice))
    .map(({ s, phase }, idx) => ({
      n: idx + 1,
      id: s.id,
      phase,
      title: s.title,
      owner: s.owner,
      stop: s.owner !== "your-agent" && s.owner !== "done-for-you",
      ...(s.ownerWhy ? { ownerWhy: s.ownerWhy } : {}),
      ...(s.agentTask ? { agentTask: f(s.agentTask) } : {}),
      actions: s.actions.map((a) => ({
        do: f(a.do),
        ...(a.url ? { url: a.url } : {}),
        ...(a.values ? { values: a.values.map((v) => ({ field: v.field, value: f(v.value) })) } : {}),
        ...(a.expect ? { expect: f(a.expect) } : {}),
      })),
      pitfalls: s.pitfalls.map((p) => ({ what: f(p.what), ...(p.error ? { error: p.error } : {}), fix: f(p.fix) })),
    }));
  const picked = i.stepId ? steps.filter((s) => s.id === i.stepId) : steps;
  if (i.stepId && !picked.length) return text(`No step "${i.stepId}" on this path.`, true);
  return json({
    guide: `${env.base}/lab/${g.slug}`,
    path: choice,
    rules:
      "Do steps whose owner is your-agent, in order. Where stop is true, stop and hand back to the developer. Never accept terms, click Allow, publish, submit for review, enable billing, or read or store a client secret.",
    steps: picked,
  });
}

export async function generateGuideTool(i: z.infer<typeof McpInputs.generate_guide>, env: McpEnv): Promise<Text> {
  const { app, ...inputs } = i;
  const r = await beginRun({ query: app, inputs }, env.headers, env.store);
  if (!r.ok) return text(r.error, true);
  return json({
    runId: r.runId,
    url: `${env.base}/runs/${r.runId}`,
    status: r.attached ? "already running: attached to the same request" : "started",
    next: "The run takes about 2 minutes. Open the URL to watch it, then call get_guide with the slug it reports.",
  });
}
