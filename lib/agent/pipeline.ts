import { compose } from "./compose";
import { isWithdrawnVersion } from "@/lib/withdrawn";
import { toTimeline } from "./to-timeline";
import { isHostingSite } from "@/lib/logo";
import type { ComposeOutput } from "./types";
import type { LabGuide } from "@/lib/schema/guide-v2";
import { createHash } from "node:crypto";
import { ulid } from "ulid";
import { composioClaims, findToolkit, snapshotDate, snapshotUrls, toolkitStatus } from "@/lib/composio/snapshot";
import { checkInvariants, type Violation, normaliseUrl } from "@/lib/rules/invariants";
import { Guide, type Claim, type Inputs } from "@/lib/schema/guide";
import type { RunEvent } from "@/lib/schema/events";
import { keys, TTL } from "@/lib/store/keys";
import type { Store } from "@/lib/store";
import { ModelStopError, seenUrls, type ModelClient, type ModelResult } from "./anthropic";
import { collectClaims } from "@/lib/rules/claims";
import { assemble, ClaimFactory, draftGroup, GROUP_SECTIONS, type Drafts } from "./draft";
import { guideChanged } from "@/lib/guide-cache";
import { saveGuideVersion } from "@/lib/guides";
import { derive } from "./derive";
import { addUsage, emptyUsage, type ModelId, type StageName, type Usage } from "./models";
import type { DraftGroupKey } from "./prompts/draft";
import { docsMap } from "./docs-map";
import { stepOf } from "./steps-feed";
import { fillGaps, missingFacts } from "./gaps";
import { relatedNotes } from "./related";
import { runProbes, type ProbeFetch, type ProbeRecord } from "./probes";
import { voices } from "./voices";
import { research, type ResearchResult } from "./research";
import { confirmNoOAuth } from "./no-oauth";
import { hostOf, resolve, slugify } from "./resolve";
import { selfCheck } from "./selfcheck";
import type { EvidenceNote, ResolveOutput } from "./types";

/**
 * Orchestrates a live run (architecture §5): P0 cache → P1 resolve →
 * P2 research ∥ P2b probes → P3 draft ×3 → P4 self-check → P4b derive →
 * P5 persist. Every event is appended to the run's event list before it is
 * delivered, so a reload or a second viewer can replay the run.
 */
export const FRESH_DAYS = 7;
export const STOP_BEFORE_DEADLINE_MS = 20_000;
export const DEFAULT_RUN_MS = 280_000;

export type RunInputs = Omit<Inputs, "assumedDefaults">;

export interface RunRequest {
  runId: string;
  query: string;
  inputs: RunInputs;
  /** Bypass the 7-day cache (the "Regenerate" button, A5). */
  regenerate?: boolean;
  /**
   * Library runs only (A6): first-hand notes from the app's evidence pack and
   * provider path, added to the research notes as `hands_on` evidence.
   */
  library?: { notes: EvidenceNote[]; providerPathRef?: string };
}

export interface PipelineDeps {
  model: ModelClient;
  store: Store;
  probeGet?: ProbeFetch;
  now?: () => Date;
  /** Epoch ms after which no new stage starts (from getDeadline() − 20 s, else start + 280 s). */
  stopAt?: number;
  onEvent?: (e: RunEvent) => void;
  onUsage?: (u: { stage: StageName; key: string; model: ModelId; usage: Usage }) => void | Promise<void>;
}

export interface RunOutcome {
  guide: Guide | null;
  usage: Usage;
  timingsMs: Record<string, number>;
  /** Set when a new guide was persisted: the URLs it may cite (INV-4) and the rule notes left (evaluation, M8). */
  allowedUrls?: string[];
  violations?: Violation[];
  /** The assembled guide before the self-check (LE-13). */
  preSelfCheck?: Guide;
}

/** Hash of the non-default inputs; empty when every input was defaulted. */
export function inputsHash(inputs: RunInputs): string {
  const stated = Object.fromEntries(
    Object.entries({
      audience: inputs.audience,
      useCase: inputs.useCase?.trim() || undefined,
      accountType: inputs.accountType,
      dataOnServers: inputs.dataOnServers,
    }).filter(([, v]) => v !== undefined),
  );
  if (Object.keys(stated).length === 0) return "";
  return createHash("sha256").update(JSON.stringify(stated)).digest("hex").slice(0, 8);
}

export const guideSlug = (base: string, inputs: RunInputs) => {
  const h = inputsHash(inputs);
  return h ? `${base}~${h}` : base;
};

export function assumedDefaults(inputs: RunInputs): string[] {
  const out: string[] = [];
  if (!inputs.audience) out.push("Audience not stated: all three stages (testing, private, public) are shown.");
  if (!inputs.accountType) out.push("Account type not stated: the Blocked rating is not applied.");
  if (inputs.dataOnServers === undefined)
    out.push(
      "Not stated whether restricted data is stored on your servers: security-assessment requirements are shown as conditional.",
    );
  return out;
}

/** The base slug for a query before resolving: a known toolkit, else a slugified name. */
export const candidateSlug = (query: string) => findToolkit(query) ?? slugify(query);

export async function freshGuide(store: Store, slug: string, now: Date): Promise<Guide | null> {
  const version = await store.get<string>(keys.guideLatest(slug));
  if (!version) return null;
  const guide = await store.get<Guide>(keys.guideVersion(slug, version));
  if (!guide || isWithdrawnVersion(slug, guide.meta.generatedAt)) return null;
  const ageDays = (now.getTime() - new Date(guide.meta.generatedAt).getTime()) / 86_400_000;
  return ageDays <= FRESH_DAYS ? guide : null;
}

const TIMEOUT = Symbol("timeout");

export async function runPipeline(req: RunRequest, deps: PipelineDeps): Promise<RunOutcome> {
  const now = deps.now ?? (() => new Date());
  const started = now().getTime();
  // The guide as assembled before the self-check (LE-13); set once drafting is done.
  const snapshot: { preSelfCheck?: Guide } = {};
  const stopAt = deps.stopAt ?? started + DEFAULT_RUN_MS;
  const today = now().toISOString().slice(0, 10);
  const timings: Record<string, number> = {};
  const models: Record<string, string> = {};
  let usage = emptyUsage();
  let partial = false;

  // Events are appended in order, even when stages finish concurrently.
  let chain: Promise<unknown> = Promise.resolve();
  const emit = (raw: RunEvent) => {
    const e: RunEvent =
      raw.type === "activity" || raw.type === "run.started" || raw.type === "step"
        ? { ...raw, at: raw.at ?? now().toISOString() }
        : raw;
    chain = chain.then(async () => {
      try {
        await deps.store.append(keys.runEvents(req.runId), e, TTL.runEvents);
      } catch {
        /* Redis down: still stream (EC-H02) */
      }
      deps.onEvent?.(e);
    });
    return chain;
  };
  const activity = (stage: string, message: string, detail?: string, app?: { product: string; domain?: string }) =>
    emit({ type: "activity", stage, message, ...(detail ? { detail } : {}), ...(app ? { app } : {}) });
  const fail = async (
    stage: string,
    code: string,
    message: string,
    recoverable: boolean,
    suggestions?: { label: string; query: string }[],
  ) => {
    await emit({
      type: "run.error",
      stage,
      code,
      message,
      recoverable,
      ...(suggestions?.length ? { suggestions } : {}),
    });
    await deps.store
      .set(
        keys.runMeta(req.runId),
        { status: "error", startedAt: new Date(started).toISOString() },
        { ttlSeconds: TTL.runMeta },
      )
      .catch(() => {});
    return { guide: null, usage, timingsMs: timings };
  };
  // Every model call is counted, including ones whose output later fails to parse.
  const record = async (key: string, stage: StageName, model: ModelId, u: Usage) => {
    usage = addUsage(usage, u);
    models[stage] = model;
    await deps.onUsage?.({ stage, key, model, usage: u });
  };
  const model: ModelClient = {
    async call(c) {
      try {
        const r = await deps.model.call({
          ...c,
          onBlock: (b) => {
            const st = stepOf(b);
            if (st) void emit({ type: "step", stage: c.stage, ...st });
          },
        });
        await record(c.key, c.stage, r.model, r.usage);
        return r;
      } catch (e) {
        if (e instanceof ModelStopError && e.spent) await record(c.key, c.stage, e.spent.model, e.spent.usage);
        throw e;
      }
    },
  };
  const timed = async <T>(name: string, p: Promise<T>): Promise<T> => {
    const t = Date.now();
    try {
      return await p;
    } finally {
      timings[name] = (timings[name] ?? 0) + (Date.now() - t);
    }
  };
  /** Resolves with TIMEOUT at the stop time; the underlying work is abandoned, not awaited. */
  const beforeStop = <T>(p: Promise<T>): Promise<T | typeof TIMEOUT> => {
    const ms = stopAt - Date.now();
    if (ms <= 0) return Promise.resolve(TIMEOUT);
    let timer: ReturnType<typeof setTimeout>;
    return Promise.race([
      p.finally(() => clearTimeout(timer)),
      new Promise<typeof TIMEOUT>((r) => (timer = setTimeout(() => r(TIMEOUT), ms))),
    ]);
  };

  await emit({
    type: "run.started",
    runId: req.runId,
    query: req.query,
    inputs: { ...req.inputs, assumedDefaults: assumedDefaults(req.inputs) },
  });
  await deps.store
    .set(
      keys.runMeta(req.runId),
      { status: "running", startedAt: new Date(started).toISOString() },
      { ttlSeconds: TTL.runMeta },
    )
    .catch(() => {});

  // P0: cache (A5)
  if (!req.regenerate) {
    const slug = guideSlug(candidateSlug(req.query), req.inputs);
    const cached = await freshGuide(deps.store, slug, now()).catch(() => null);
    if (cached) return finishCached(cached);
  }

  async function finishCached(g: Guide): Promise<RunOutcome> {
    await activity(
      "cache",
      `Using the guide generated on ${g.meta.generatedAt.slice(0, 10)} (less than ${FRESH_DAYS} days old).`,
    );
    await emit({
      type: "run.done",
      slug: g.slug,
      version: g.version,
      partial: g.meta.partial,
      at: new Date().toISOString(),
    });
    await deps.store
      .set(
        keys.runMeta(req.runId),
        { status: "done", slug: g.slug, version: g.version, startedAt: new Date(started).toISOString() },
        { ttlSeconds: TTL.runMeta },
      )
      .catch(() => {});
    return { guide: g, usage, timingsMs: timings };
  }

  // P1: resolve
  await activity("resolve", `Identifying "${req.query}"…`);
  // One automatic retry (about $0.02): identifying a real app occasionally fails once (EC-B15).
  let attempt = await timed("resolve", resolve(model, req.query)).catch((e: unknown) => e);
  if (attempt instanceof Error || !(attempt as Awaited<ReturnType<typeof resolve>>).out.found) {
    await activity("resolve", "Couldn't identify it on the first try; trying once more…");
    const second = await timed("resolve", resolve(model, req.query, "resolve.retry")).catch((e: unknown) => e);
    if (!(second instanceof Error)) attempt = second;
  }
  if (attempt instanceof Error)
    return fail(
      "resolve",
      attempt instanceof ModelStopError ? attempt.code : "resolve_failed",
      `Couldn't identify "${req.query}" just now: ${message(attempt)}`,
      true,
    );
  const resolved: ResolveOutput = (attempt as Awaited<ReturnType<typeof resolve>>).out;
  const resolveResult: ModelResult = (attempt as Awaited<ReturnType<typeof resolve>>).result;
  if (!resolved.found)
    return fail(
      "resolve",
      "not_found",
      `Couldn't identify a developer platform for "${req.query}". Try the product's full name or its developer-docs URL.`,
      true,
      resolved.alternatives.slice(0, 3),
    );

  const baseSlug = findToolkit(resolved.slug) ?? findToolkit(resolved.product) ?? resolved.slug;
  const slug = guideSlug(baseSlug, req.inputs);
  await activity(
    "resolve",
    `Resolved to ${resolved.product} (${resolved.provider})${resolved.devDocsUrl ? `, ${hostOf(resolved.devDocsUrl)}` : ""}.`,
    resolved.assumption ?? undefined,
    {
      product: resolved.product || req.query,
      // The logo: the docs host unless it hosts others' docs (github.com), then an official domain.
      ...(() => {
        const host = hostOf(resolved.devDocsUrl);
        const domain =
          host && !isHostingSite(host)
            ? host
            : (resolved.officialDomains
                .map((d) => d.replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
                .find((d) => !isHostingSite(d)) ?? host);
        return domain ? { domain } : {};
      })(),
    },
  );
  if (!req.regenerate) {
    const cached = await freshGuide(deps.store, slug, now()).catch(() => null);
    if (cached) return finishCached(cached);
  }

  const status = toolkitStatus(baseSlug);
  const composio = composioClaims(status);
  const allowed = new Set<string>(snapshotUrls.map(normaliseUrl));
  seenUrls(resolveResult.responses).forEach((s) => allowed.add(normaliseUrl(s.url)));

  const base = {
    schemaVersion: 1 as const,
    slug,
    version: ulid(),
    origin: "live" as const,
    ...(req.library?.providerPathRef ? { providerPathRef: req.library.providerPathRef } : {}),
    resolved: {
      product: resolved.product || req.query,
      provider: resolved.provider || resolved.product || req.query,
      devDomain: hostOf(resolved.devDocsUrl) || resolved.officialDomains[0] || "unknown",
      authType: resolved.authType,
      ...(resolved.assumption ? { assumption: resolved.assumption } : {}),
      alternatives: resolved.alternatives.slice(0, 2),
    },
    inputs: { ...req.inputs, assumedDefaults: assumedDefaults(req.inputs) },
  };

  // Not OAuth 2.0? (EC-B03) Identifying the app only guessed it. Confirm from the provider's own
  // docs and the free endpoint checks (OAuth metadata, an MCP server) before saying so; if the docs
  // show OAuth for third-party apps after all, carry on with the full guide.
  if (resolved.authType !== "oauth2") {
    const outcome = await notOAuth();
    if (outcome) return outcome;
  }

  // P2 research ∥ P2b probes
  await activity("research", "Reading official documentation, then filling gaps from other sources…");
  const probeHosts = [
    hostOf(resolved.authorizeUrl ?? ""),
    ...resolved.officialDomains.map((d) => d.replace(/^https?:\/\//, "").replace(/\/.*$/, "")),
  ].filter(Boolean);
  // Free leads first (plan 1c, 1d): the provider's docs index and other developers' threads.
  void emit({
    type: "step",
    stage: "research",
    kind: "read",
    text: `the docs index of ${hostOf(resolved.devDocsUrl) || "the provider's docs"}`,
  });
  void emit({
    type: "step",
    stage: "research",
    kind: "search",
    text: `Stack Overflow, GitHub issues and ${resolved.provider}'s forum for "${resolved.product} OAuth"`,
  });
  const [startPages, threads] = await Promise.all([
    docsMap(
      { devDocsUrl: resolved.devDocsUrl, officialDomains: resolved.officialDomains, product: resolved.product },
      { ...(deps.probeGet ? { get: deps.probeGet } : {}) },
    ).catch(() => []),
    voices(
      { product: resolved.product, officialDomains: resolved.officialDomains },
      { ...(deps.probeGet ? { get: deps.probeGet } : {}), now: now() },
    ).catch(() => []),
  ]);
  if (startPages.length || threads.length)
    await activity(
      "research",
      `Found ${startPages.length} relevant ${startPages.length === 1 ? "page" : "pages"} in ${resolved.provider}'s docs index and ${threads.length} developer ${threads.length === 1 ? "thread" : "threads"} to read first.`,
    );
  const researchP = timed(
    "research",
    research(model, resolved, { ...req.inputs, assumedDefaults: [] }, { startPages, voices: threads }),
  ).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
  const probesP = timed(
    "probes",
    runProbes({ hosts: probeHosts, authorizeUrl: resolved.authorizeUrl ?? undefined }, { get: deps.probeGet, now }),
  );
  const [researchOut, probes] = await Promise.all([beforeStop(researchP), probesP.catch(() => [] as ProbeRecord[])]);
  for (const p of probes)
    void emit({
      type: "step",
      stage: "research",
      kind: "check",
      text: `${p.url.replace(/^https?:\/\//, "").slice(0, 90)} (no credentials): ${p.summary}`.slice(0, 200),
      url: p.url,
    });

  let researchResult: ResearchResult | undefined;
  if (researchOut === TIMEOUT) {
    partial = true;
    await activity("research", "Research did not finish in time; continuing with what is known.");
  } else if (researchOut instanceof Error) {
    await activity(
      "research",
      "Research failed; continuing with probes and the Composio snapshot.",
      message(researchOut),
    );
  } else researchResult = researchOut;

  // P2c: what's still missing, researched once and only that (plan 1e).
  if (researchResult) {
    const missing = missingFacts(researchResult.notes);
    if (missing.length) {
      await activity(
        "research",
        `Still missing: ${[...new Set(missing.map((m) => m.topic))].join(", ")}. Looking for exactly those…`,
      );
      const gap = await beforeStop(
        timed("research.gap", fillGaps(model, resolved, { ...req.inputs, assumedDefaults: [] }, researchResult)),
      ).catch(() => null);
      if (gap && gap !== TIMEOUT) {
        researchResult = gap.result;
        await activity("research", `Follow-up research added ${gap.added} notes.`);
      }
    }
  }

  const notes: EvidenceNote[] = [
    ...(researchResult?.notes ?? []),
    ...probes
      .filter((p) => p.conclusive)
      .map((p, i) => ({
        id: `p${i + 1}`,
        kind: "probe" as const,
        topic: "registration",
        fact: p.summary,
        url: p.url,
        title: `Probe of ${hostOf(p.url)}`,
        quote: p.excerpt,
      })),
    {
      id: "c1",
      kind: "composio",
      topic: "registration",
      fact: composio.needOwnApp.text,
      url: composio.needOwnApp.sources[0].url,
      title: composio.needOwnApp.sources[0].title,
      quote: composio.needOwnApp.sources[0].quote,
    },
    {
      id: "c2",
      kind: "composio",
      topic: "registration",
      fact: composio.redirect.text,
      url: composio.redirect.sources[0].url,
      title: composio.redirect.sources[0].title,
      quote: composio.redirect.sources[0].quote,
    },
  ];
  // Our own tests of a related product in the same console (plan 1f); never for library runs.
  if (!req.library) {
    const related = await relatedNotes(resolved).catch(() => []);
    notes.push(...related);
    related.forEach((n) => allowed.add(normaliseUrl(n.url)));
  }
  if (req.library) {
    notes.push(...req.library.notes);
    req.library.notes.forEach((n) => allowed.add(normaliseUrl(n.url)));
  }
  researchResult?.seen.forEach((s) => allowed.add(normaliseUrl(s.url)));
  probes.forEach((p) => allowed.add(normaliseUrl(p.url)));
  const official = notes.filter((n) => n.kind === "official").length;
  await emit({
    type: "progress",
    stage: "research",
    counts: {
      sources: researchResult?.seen.length ?? 0,
      notes: researchResult?.notes.length ?? 0,
      official,
      probes: probes.length,
    },
  });
  await activity(
    "research",
    `Read ${researchResult?.seen.length ?? 0} sources; kept ${researchResult?.notes.length ?? 0} notes (${official} official); ${probes.length} probes (${probes.filter((p) => p.conclusive).length} conclusive).`,
    researchResult && researchResult.dropped > 0
      ? `${researchResult.dropped} notes dropped: URL not in tool results.`
      : undefined,
  );

  // P3 draft ×3 in parallel; each group is announced as it lands.
  const context = [
    `Product: ${base.resolved.product} (provider ${base.resolved.provider}); developer docs: ${resolved.devDocsUrl || "not found"}.`,
    `Developer's inputs: ${JSON.stringify(req.inputs)}`,
    `Composio managed app for this toolkit: ${status.managed} (snapshot ${snapshotDate}).`,
    official < 2 ? 'Few official notes were found: tag verdict claims "?" unless a note supports them.' : "",
  ]
    .filter(Boolean)
    .join("\n");
  const drafts: Drafts = {};
  const draftF = new ClaimFactory(notes, today);
  const groups: DraftGroupKey[] = ["g1", "g2", "g3"];
  await activity("draft", "Drafting the guide from the notes…");
  const settled = await beforeStop(
    timed(
      "draft",
      Promise.allSettled(
        groups.map(async (g) => {
          const { data } = await draftGroup(model, g, context, notes);
          (drafts as Record<string, unknown>)[g] = data;
          await emit({ type: "section.ready", section: GROUP_SECTIONS[g].join(","), data });
        }),
      ),
    ),
  );
  if (settled === TIMEOUT) partial = true;
  else
    settled.forEach((s, i) => {
      if (s.status === "rejected")
        void activity("draft", `Drafting ${GROUP_SECTIONS[groups[i]].join(", ")} failed.`, message(s.reason));
    });
  // Groups that finished after the stop are ignored for consistency.
  const final: Drafts = { ...drafts };
  const assembled = assemble(
    final,
    draftF,
    partial ? "Not researched in time" : "Not drafted (the drafting step failed)",
  );

  const guide: Guide = {
    ...base,
    pattern: assembled.pattern ?? "P1",
    sections: {
      followUps: [],
      verdict: {
        byStage: assembled.verdictStages.map((v) => ({ ...v, difficulty: "easy", difficultyReason: "pending" })),
        doThisNext: { byState: {}, default: "pending" },
      },
      needOwnApp: {
        managedAvailable: status.managed,
        snapshotDate,
        claims: [composio.needOwnApp, ...assembled.needOwnAppClaims],
      },
      scopes: assembled.scopes,
      startNow: assembled.startNow,
      steps: assembled.steps,
      afterApproval: assembled.afterApproval,
      usersSee: assembled.usersSee,
      blockers: assembled.blockers,
      adminKit: assembled.adminKit,
      composio: { claims: assembled.composio.claims, callbackUri: composio.redirect },
      evidence: {
        conflicts: assembled.conflicts,
        corrections: [],
        unknowns: dedupeTopics([
          ...assembled.unknowns,
          ...(researchResult?.gaps ?? []),
          ...(official < 2
            ? [
                {
                  topic: "official-docs",
                  howToFindOut: "No official documentation was found; check the provider's developer site directly.",
                },
              ]
            : []),
        ]),
      },
    },
    probes: probes.map((p) => ({
      url: p.url,
      at: p.at,
      status: p.status,
      summary: p.summary,
      ...(p.mcp ? { mcp: p.mcp } : {}),
    })),
    meta: meta(partial),
  };

  // P4 self-check. The guide as drafted is kept for the evaluation's before/after count (LE-13).
  snapshot.preSelfCheck = structuredClone(guide);
  if (Date.now() < stopAt) {
    await emit({ type: "progress", stage: "selfcheck", counts: { claims: collectClaims(guide).length } });
    await activity("selfcheck", "Checking every claim against its sources…");
    const report = await beforeStop(
      timed(
        "selfcheck",
        selfCheck(model, guide, notes, {
          allowedUrls: allowed,
          today,
          onChecked: (c) =>
            void emit({
              type: "claim.checked",
              claimId: c.id,
              status: c.check.status,
              ...(c.check.note ? { note: c.check.note } : {}),
            }),
        }),
      ),
    );
    if (report === TIMEOUT) {
      partial = true;
      await activity("selfcheck", "The self-check did not finish in time: claims are shown as not checked.");
    } else {
      guide.sections.evidence.corrections = report.corrections;
      const counts = countChecks(guide);
      await activity(
        "selfcheck",
        `Checked: ${counts.confirmed} confirmed, ${counts.downgraded} downgraded, ${counts.corrected} corrected, ${counts.unknown} not checked.`,
        report.failed,
      );
    }
  } else partial = true;

  guide.meta = meta(partial);
  const done = derive(guide);
  done.timeline = (await timelineOf(done)) ?? undefined;
  return persist(done, allowed);

  // ---- helpers bound to this run ----

  /** The short guide for an app without OAuth for third-party apps; null when the docs show OAuth after all. */
  async function notOAuth(): Promise<RunOutcome | null> {
    await activity(
      "research",
      `The first look says ${resolved.product} uses ${AUTH_LABEL[resolved.authType]}, not OAuth 2.0. Checking its own docs and endpoints before saying so…`,
    );
    const hosts = resolved.officialDomains
      .map((d) => d.replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
      .filter(Boolean);
    const [confirmed, probes] = await Promise.all([
      beforeStop(timed("research", confirmNoOAuth(model, resolved))).catch((e: unknown) =>
        e instanceof Error ? e : new Error(String(e)),
      ),
      timed("probes", runProbes({ hosts }, { get: deps.probeGet, now })).catch(() => [] as ProbeRecord[]),
    ]);
    for (const p of probes)
      void emit({
        type: "step",
        stage: "research",
        kind: "check",
        text: `${p.url.replace(/^https?:\/\//, "").slice(0, 90)} (no credentials): ${p.summary}`.slice(0, 200),
        url: p.url,
      });
    const result = confirmed === TIMEOUT || confirmed instanceof Error ? null : confirmed;
    if (!result) partial = true;
    if (result?.verdict === "oauth") {
      await activity(
        "research",
        `${resolved.product}'s docs show OAuth for third-party apps after all: writing the full guide.`,
      );
      resolved.authType = "oauth2";
      return null;
    }
    // The docs decide the kind of guide: OAuth 1.0a still means registering an app (EC-B16).
    if (result?.verdict === "oauth1") resolved.authType = "oauth1";
    else if (result?.verdict === "no-oauth" && resolved.authType === "oauth1") resolved.authType = "other";
    base.resolved = { ...base.resolved, authType: resolved.authType };
    result?.seen.forEach((x) => allowed.add(normaliseUrl(x.url)));
    probes.forEach((p) => allowed.add(normaliseUrl(p.url)));
    const claims = noOAuthClaims(result?.notes ?? [], resolved, today);
    const guide = emptyGuide(base, "NOT_OAUTH2", claims, today);
    guide.probes = probes;
    const mcp = probes.find((p) => p.mcp)?.mcp;
    guide.sections.verdict.doThisNext = {
      byState: {},
      default:
        resolved.authType === "oauth1"
          ? `Register an OAuth 1.0a app with ${resolved.product} to get a consumer key and secret; each user then approves it once.`
          : mcp
            ? `No OAuth app to register: connect your agent through ${resolved.product}'s MCP server, which handles OAuth itself, or use ${AUTH_LABEL[resolved.authType]} on its API.`
            : `No OAuth app to register: ${resolved.product} uses ${AUTH_LABEL[resolved.authType]}.`,
    };
    await emit({ type: "section.ready", section: "needOwnApp", data: guide.sections.needOwnApp });
    if (Date.now() < stopAt) {
      await emit({ type: "progress", stage: "selfcheck", counts: { claims: collectClaims(guide).length } });
      await activity("selfcheck", "Checking every claim against its sources…");
      const report = await beforeStop(
        timed(
          "selfcheck",
          selfCheck(model, guide, result?.notes ?? [], {
            allowedUrls: allowed,
            today,
            onChecked: (c) =>
              void emit({
                type: "claim.checked",
                claimId: c.id,
                status: c.check.status,
                ...(c.check.note ? { note: c.check.note } : {}),
              }),
          }),
        ),
      );
      if (report === TIMEOUT) partial = true;
      else guide.sections.evidence.corrections = report.corrections;
    } else partial = true;
    guide.meta = meta(partial);
    await activity("compose", "Writing the guide from the checked claims…");
    const why: string[] = [];
    guide.timeline = toTimeline(guide, undefined, why) ?? undefined;
    if (!guide.timeline) {
      await activity("compose", "Couldn't assemble the guide.", why.join("; ").slice(0, 300));
      return fail("compose", "invalid_guide", "Couldn't assemble the guide in the page format. Try again.", true);
    }
    return persist(guide, allowed);
  }

  /** P4c: the timeline format (A37). Compose adds instructions and times; without it the conversion is code-only. */
  async function timelineOf(g: Guide): Promise<LabGuide | null> {
    let composed: ComposeOutput | undefined;
    if (Date.now() < stopAt) {
      await activity("compose", "Writing the step-by-step timeline from the checked claims…");
      const out = await beforeStop(timed("compose", compose(model, g))).catch((e: unknown) => {
        void activity("compose", "Writing the steps failed; using the checked claims as they are.", message(e));
        return null;
      });
      if (out && out !== TIMEOUT) composed = out.data;
    }
    const why: string[] = [];
    const timeline = (composed && toTimeline(g, composed, why)) || toTimeline(g, undefined, why);
    // A failed conversion used to be silent (the page fell back to the earlier format): say why.
    if (!timeline)
      await activity(
        "compose",
        "Couldn't build the timeline; the guide uses the earlier format.",
        why.join("; ").slice(0, 300),
      );
    if (timeline)
      await emit({
        type: "progress",
        stage: "compose",
        counts: { steps: timeline.phases.reduce((n, p) => n + p.steps.length, 0), code: timeline.oauth ? 1 : 0 },
      });
    await activity(
      "compose",
      timeline
        ? `Timeline ready: ${timeline.phases.reduce((n, p) => n + p.steps.length, 0)} steps${timeline.oauth ? ", with generated code" : ""}.`
        : "The timeline couldn't be assembled; the guide shows in the earlier format.",
    );
    return timeline;
  }

  function meta(isPartial: boolean): Guide["meta"] {
    return {
      generatedAt: now().toISOString(),
      models,
      stageTimingsMs: { ...timings },
      tokens: { input: usage.input + usage.cacheRead + usage.cacheWrite, output: usage.output },
      sourcesRead: allowed.size,
      partial: isPartial,
    };
  }

  async function persist(g: Guide, allowedUrls: Set<string>): Promise<RunOutcome> {
    g.meta = {
      ...g.meta,
      stageTimingsMs: { ...timings },
      models,
      tokens: { input: usage.input + usage.cacheRead + usage.cacheWrite, output: usage.output },
    };
    const parsed = Guide.safeParse(g);
    if (!parsed.success)
      return fail(
        "persist",
        "invalid_guide",
        `The generated guide failed validation: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
        false,
      );
    const violations = checkInvariants(parsed.data, { allowedUrls });
    if (violations.length > 0)
      await activity(
        "persist",
        `${violations.length} rule notes remain (shown in the evidence section).`,
        violations
          .slice(0, 5)
          .map((v) => `${v.invariant} ${v.path}`)
          .join("; "),
      );
    try {
      await saveGuideVersion(deps.store, parsed.data);
      guideChanged(g.slug);
      await deps.store.set(
        keys.runMeta(req.runId),
        { status: "done", slug: g.slug, version: g.version, startedAt: new Date(started).toISOString() },
        { ttlSeconds: TTL.runMeta },
      );
    } catch {
      await activity("persist", "Storage unavailable: this guide is not persisted.");
    }
    await emit({
      type: "run.done",
      slug: g.slug,
      version: g.version,
      partial: g.meta.partial,
      at: new Date().toISOString(),
    });
    await chain;
    return {
      guide: parsed.data,
      usage,
      timingsMs: timings,
      allowedUrls: [...allowedUrls],
      violations,
      preSelfCheck: snapshot.preSelfCheck,
    };
  }
}

const AUTH_LABEL: Record<ResolveOutput["authType"], string> = {
  oauth2: "OAuth 2.0",
  oauth1: "OAuth 1.0a",
  api_key: "API keys",
  basic: "basic authentication",
  other: "a non-OAuth credential",
};

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function dedupeTopics<T extends { topic: string; howToFindOut: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items
    .filter((i) => i.topic.trim())
    .map((i) => ({ ...i, howToFindOut: i.howToFindOut.trim() || "Not stated in the sources read." }))
    .filter((i) => (seen.has(i.topic) ? false : (seen.add(i.topic), true)));
}

function countChecks(g: Guide) {
  const counts = { confirmed: 0, downgraded: 0, corrected: 0, unknown: 0 };
  for (const { claim } of collectClaims(g)) counts[claim.check.status]++;
  return counts;
}

/**
 * Claims for an app without OAuth for third-party apps, from the confirmation notes: [S] only on the
 * provider's own pages, [R] otherwise (the Amplitude guide had a connector vendor's page as [S]).
 * With no note on the auth method, an unknown claim says so.
 */
export function noOAuthClaims(
  notes: EvidenceNote[],
  r: Pick<ResolveOutput, "product" | "authType">,
  today: string,
): Claim[] {
  const order = ["auth-method", "other-oauth", "register-app", "review", "get-credential", "first-call"];
  const claims: Claim[] = notes
    .filter((n) => order.includes(n.topic))
    .sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic))
    .slice(0, 10)
    .map((n, i) => ({
      id: `${n.topic}-${i + 1}`,
      text: n.fact,
      tag: n.kind === "official" ? ("S" as const) : ("R" as const),
      sources: [{ url: n.url, title: n.title, quote: n.quote, retrievedAt: today }],
      lastChecked: today,
      check: { status: "unknown" as const },
    }));
  if (!claims.some((c) => c.id.startsWith("auth-method")))
    claims.unshift({
      id: "auth-method-0",
      text:
        r.authType === "oauth1"
          ? `${r.product} appears to offer OAuth 1.0a, not OAuth 2.0, to third-party apps; no official page read in this run confirmed it.`
          : `${r.product} appears not to offer OAuth 2.0 to third-party apps (it seems to use ${AUTH_LABEL[r.authType]}); no official page read in this run confirmed it.`,
      tag: "?",
      sources: [],
      lastChecked: today,
      check: { status: "unknown" },
    });
  return claims;
}

function emptyGuide(
  base: Omit<Guide, "pattern" | "sections" | "probes" | "meta">,
  pattern: Guide["pattern"],
  needOwnAppClaims: Claim[],
  today: string,
): Guide {
  return {
    ...base,
    pattern,
    sections: {
      followUps: [],
      verdict: { byStage: [], doThisNext: { byState: {}, default: "pending" } },
      needOwnApp: { managedAvailable: "unknown", snapshotDate, claims: needOwnAppClaims },
      scopes: { tiers: [], options: [] },
      startNow: [],
      steps: [],
      afterApproval: [],
      usersSee: { byStage: [], briefingNote: "" },
      blockers: [],
      adminKit: { when: [], note: "" },
      composio: { claims: [] },
      evidence: { conflicts: [], corrections: [], unknowns: [] },
    },
    probes: [],
    meta: {
      generatedAt: `${today}T00:00:00.000Z`,
      models: {},
      stageTimingsMs: {},
      tokens: { input: 0, output: 0 },
      sourcesRead: 0,
      partial: false,
    },
  };
}
