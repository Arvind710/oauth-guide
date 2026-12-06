import { z } from "zod";
import { beginRun } from "@/lib/agent/begin-run";
import { lookupError } from "@/lib/error-lookup";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { renderLabMarkdown } from "@/lib/lab/markdown";
import { applies, cleanAnswers, defaultAnswers, invalidReason } from "@/lib/lab/path";
import { cleanInputs, defaultInputs, fill, fillValues } from "@/lib/lab/templates";
import { listGuides, loadGuide, loadGuideVersion, loadTimeline } from "@/lib/guides";
import { renderMarkdown } from "@/lib/render/markdown";
import { AccountType, AudienceStage } from "@/lib/schema/guide";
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
    answers: z
      .record(z.string().max(40), z.array(z.string().max(300)).max(20))
      .optional()
      .describe(
        'Answers by question ID, e.g. {"audience": ["testing"]}. Omitted questions use their defaults. Call without answers to see the questions and options.',
      ),
    details: z
      .record(z.string().max(40), z.string().max(300))
      .optional()
      .describe('The developer\'s details by field ID, e.g. {"appName": "Inbox Pilot", "redirectUri": "…"}.'),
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
  const timeline = i.version ? undefined : await loadTimeline(i.slug, env.store);
  if (timeline) {
    if (i.format === "json")
      return json({ source: loadLabGuide(i.slug) ? "library" : "live", format: "timeline", guide: timeline });
    return text(
      renderLabMarkdown(timeline, defaultAnswers(timeline), defaultInputs(timeline), {
        url: `${env.base}/guides/${i.slug}`,
      }),
    );
  }
  const loaded = i.version ? await loadGuideVersion(i.slug, i.version, env.store) : await loadGuide(i.slug, env.store);
  if (!loaded) return text(`No guide for "${i.slug}". Call list_guides, or generate_guide for a new app.`, true);
  if (i.format === "json") return json({ source: loaded.source, guide: loaded.guide });
  return text(renderMarkdown(loaded.guide, { baseUrl: env.base, source: loaded.source }));
}

export async function findErrorTool(i: z.infer<typeof McpInputs.find_error>, env: McpEnv): Promise<Text> {
  const hits = await lookupError(i.text, env.store);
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
export async function getSetupTasksTool(
  i: z.infer<typeof McpInputs.get_setup_tasks>,
  env: Pick<McpEnv, "base"> & { store?: Store },
): Promise<Text> {
  const g = await loadTimeline(i.slug, env.store);
  if (!g)
    return text(
      `No timeline guide for "${i.slug}". Library: ${labSlugs().join(", ")}; call list_guides for generated ones.`,
      true,
    );
  const choice = cleanAnswers(g, { ...defaultAnswers(g), ...(i.answers ?? {}) });
  const inputs = cleanInputs(g, { ...defaultInputs(g), ...(i.details ?? {}) });
  const invalid = invalidReason(g, choice);
  if (invalid) return text(invalid, true);
  const filled = fillValues(g, inputs, choice);
  const f = (t: string) => fill(t, filled);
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
    guide: `${env.base}/guides/${g.slug}`,
    answers: choice,
    questions: g.questions.map((q) => ({
      id: q.id,
      label: q.label,
      kind: q.kind,
      options: q.options.map((o) => ({ value: o.value, label: o.label })),
    })),
    details: g.fields.map((x) => ({ id: x.id, label: x.label, value: inputs[x.id] })),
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
