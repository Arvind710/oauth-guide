"use client";

import { guideSaved } from "@/lib/actions/guide-saved";
import { draftOwner } from "@/lib/agent/owner-rule";
import { Check, ChevronDown, Clock, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RunEvent } from "@/lib/schema/events";
import { RunRecovery } from "./run-recovery";
import { AppLogo } from "@/components/app-logo";

/**
 * Live run view (A8): watch the agent build a guide. A stage tracker with the
 * time each stage took, live counts (sources read, claims checked), and the
 * guide's steps appearing as they are drafted. An orb and one live line say
 * what it is doing right now (a search, a page, a check); the line opens the
 * full feed, which folds into a one-line summary when the guide is ready
 * (plan 2). Reloading replays the stored events and continues. When the guide
 * is ready, the page opens it.
 */
const TYPES = [
  "run.started",
  "activity",
  "step",
  "progress",
  "section.ready",
  "claim.checked",
  "run.done",
  "run.error",
] as const;

const STAGES = [
  { key: "resolve", label: "Identify the app" },
  { key: "research", label: "Read the provider's docs and developer reports" },
  { key: "draft", label: "Draft the guide" },
  { key: "selfcheck", label: "Check every claim against its source" },
  { key: "compose", label: "Write the step-by-step guide" },
] as const;
type StageKey = (typeof STAGES)[number]["key"];

/** "The run stopped while {…}". */
const DOING: Record<string, string> = {
  resolve: "identifying the app",
  research: "reading the provider's docs and developer reports",
  draft: "drafting the guide",
  selfcheck: "checking the claims against their sources",
  compose: "writing the step-by-step guide",
  persist: "saving the guide",
};

const OWNER: Record<string, string> = {
  agent: "Your agent",
  developer: "You",
  provider: "Provider",
  customer_admin: "Customer admin",
  page: "Done for you",
};

const secs = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
};

type FeedItem = { kind: "search" | "read" | "check" | "note"; text: string; url?: string; at?: string };

const VERB: Record<FeedItem["kind"], string> = {
  search: "Searched",
  read: "Read",
  check: "Checked",
  note: "",
};

const NOW: Record<FeedItem["kind"], string> = {
  search: "Searching",
  read: "Reading",
  check: "Checking",
  note: "",
};

/** Three shaded spheres orbiting a tilted ring: the run is working. */
export function Spheres() {
  return (
    <span className="run-orbit" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export function RunView({ runId }: { runId: string }) {
  const router = useRouter();
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [connection, setConnection] = useState<"open" | "closed" | "error" | "missing">("open");
  const [mountedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [feedOpen, setFeedOpen] = useState(false);
  const feedRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const source = new EventSource(`/api/runs/${runId}/events`);
    const onEvent = (m: MessageEvent<string>) => {
      const e = JSON.parse(m.data) as RunEvent;
      setEvents((prev) => [...prev, e]);
      if (e.type === "run.done" || e.type === "run.error") {
        source.close();
        setConnection("closed");
      }
    };
    TYPES.forEach((t) => source.addEventListener(t, onEvent));
    // After a dropped connection the browser reconnects on its own; say so again once it has.
    source.onopen = () => setConnection((c) => (c === "error" ? "open" : c));
    let received = false;
    TYPES.forEach((t) => source.addEventListener(t, () => (received = true)));
    source.onerror = () => {
      setConnection((c) => (c === "closed" ? c : "error"));
      // EC-R06: with nothing received, ask once whether the run exists at all (headers only, then abort).
      if (received) return;
      const ctrl = new AbortController();
      void fetch(`/api/runs/${runId}/events`, { signal: ctrl.signal })
        .then((res) => {
          ctrl.abort();
          if (res.status === 404) {
            source.close();
            setConnection("missing");
          }
        })
        .catch(() => undefined);
    };
    return () => source.close();
  }, [runId]);

  const view = useMemo(() => {
    const started = events.find((e) => e.type === "run.started");
    const activity = events.filter((e): e is Extract<RunEvent, { type: "activity" }> => e.type === "activity");
    const progress = (stage: string) =>
      events.filter((e) => e.type === "progress" && e.stage === stage).at(-1) as
        Extract<RunEvent, { type: "progress" }> | undefined;
    const checks = new Map<string, string>();
    for (const e of events) if (e.type === "claim.checked") checks.set(e.claimId, e.status);
    const tally: Record<string, number> = {};
    for (const s of checks.values()) tally[s] = (tally[s] ?? 0) + 1;
    const drafted = events.find(
      (e): e is Extract<RunEvent, { type: "section.ready" }> =>
        e.type === "section.ready" && e.section.startsWith("steps"),
    );
    const steps = ((drafted?.data as { steps?: { id: string; title: string; owner: string }[] } | undefined)?.steps ??
      []) as { id: string; title: string; owner: string }[];
    // A stage's first activity marks its start.
    const startOf = new Map<StageKey, number>();
    for (const a of activity) {
      const key = (a.stage === "persist" ? "compose" : a.stage) as StageKey;
      if (STAGES.some((s) => s.key === key) && !startOf.has(key)) startOf.set(key, a.at ? Date.parse(a.at) : mountedAt);
    }
    const feed: FeedItem[] = events.flatMap((e): FeedItem[] =>
      e.type === "step"
        ? [{ kind: e.kind, text: e.text, url: e.url, at: e.at }]
        : e.type === "activity"
          ? [{ kind: "note", text: e.message, at: e.at }]
          : [],
    );
    const app = activity.find((a) => a.app)?.app;
    return {
      started,
      app,
      feed,
      searches: feed.filter((f) => f.kind === "search").length,
      reads: feed.filter((f) => f.kind === "read").length,
      startAt: started?.type === "run.started" && started.at ? Date.parse(started.at) : mountedAt,
      activity,
      startOf,
      research: progress("research")?.counts,
      toCheck: progress("selfcheck")?.counts.claims ?? 0,
      written: progress("compose")?.counts,
      checked: checks.size,
      tally,
      steps,
      done: events.find((e): e is Extract<RunEvent, { type: "run.done" }> => e.type === "run.done"),
      error: events.find((e): e is Extract<RunEvent, { type: "run.error" }> => e.type === "run.error"),
      // The end is when the guide was saved, not the last progress line: saving and the last checks
      // came about a minute later on HubSpot (2 min 41 s shown for a 3 min 30 s run). Older runs have
      // no time on run.done and keep the last line.
      endAt: (() => {
        const done = events.find((e) => e.type === "run.done");
        if (done?.type === "run.done" && done.at) return Date.parse(done.at);
        const last = activity.at(-1);
        return last?.at ? Date.parse(last.at) : undefined;
      })(),
    };
  }, [events, mountedAt]);

  // The open feed follows the newest line, unless the reader has scrolled up to look back.
  const feedLength = view.feed.length;
  const stick = useRef(true);
  useEffect(() => {
    const el = feedRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [feedLength, feedOpen]);

  const finished = !!view.done || !!view.error;
  useEffect(() => {
    if (finished) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [finished]);

  // Open the guide a moment after it's ready, in place of this page: Back from the guide then goes to
  // where the search started, not to this page, which would open the guide again.
  useEffect(() => {
    if (!view.done) return;
    const slug = view.done.slug;
    // Clear the pages the browser kept (home list, an earlier guide page) so Back and the guide
    // show the new guide without a reload.
    const saved = guideSaved(slug).catch(() => undefined);
    const t = setTimeout(() => void saved.then(() => router.replace(`/guides/${slug}`)), 2500);
    return () => clearTimeout(t);
  }, [view.done, router]);

  const current = STAGES.findLast((s) => view.startOf.has(s.key))?.key;
  const currentIndex = current ? STAGES.findIndex((s) => s.key === current) : -1;
  const stageEnd = (i: number) =>
    STAGES.slice(i + 1)
      .map((s) => view.startOf.get(s.key))
      .find((t) => t !== undefined) ?? (finished ? view.endAt : undefined);
  const latest = view.activity.at(-1)?.message;
  const last = view.feed.at(-1);
  const nowLine =
    current === "selfcheck" && view.toCheck > 0
      ? `Checking claims against their sources: ${view.checked} of ${view.toCheck}`
      : last
        ? last.kind === "note"
          ? last.text
          : `${NOW[last.kind]} ${last.text}`
        : "Starting…";
  const summary = [
    view.searches && `searched ${view.searches} ${view.searches === 1 ? "time" : "times"}`,
    view.reads && `read ${view.reads} ${view.reads === 1 ? "page" : "pages"}`,
    view.checked && `checked ${view.checked} claims`,
  ]
    .filter(Boolean)
    .join(", ");
  const elapsed = (finished ? (view.endAt ?? now) : now) - view.startAt;
  const query = view.started?.type === "run.started" ? view.started.query : "your app";

  if (connection === "missing")
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">We couldn&apos;t find this run</h1>
        <p className="text-muted-foreground">
          The link may be mistyped, or the run is older than we keep. Search for the app on the home page: if a guide
          was written, it is there; if not, you can start a new run.
        </p>
        <Link href="/" className="inline-block rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">
          Go to the home page
        </Link>
      </div>
    );
  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-muted-foreground">
          {view.error ? "Stopped" : view.done ? "Guide ready" : "Writing a guide"}
        </p>
        <div className="mt-1 flex items-center gap-3">
          {view.app && <AppLogo product={view.app.product} domain={view.app.domain} size={44} boxed />}
          <h1 className="text-3xl font-bold tracking-tight">{query}</h1>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1.5 font-medium ${
              view.error
                ? "bg-destructive/10 text-destructive"
                : view.done
                  ? "bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
                  : "bg-muted text-foreground"
            }`}
          >
            {view.error ? (
              <X className="size-3.5" aria-hidden="true" />
            ) : view.done ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <Spheres />
            )}
            {view.error
              ? "Stopped"
              : view.done
                ? "Done"
                : currentIndex >= 0
                  ? `Step ${currentIndex + 1} of ${STAGES.length}`
                  : "Starting"}
          </span>
          <span className="tabular-nums">{secs(elapsed)}</span>
          {!finished && <span aria-hidden="true">·</span>}
          {!finished && <span>usually 2 to 4 minutes</span>}
          {!finished && connection === "error" && (
            <span className="text-amber-700 dark:text-amber-400">· Reconnecting…</span>
          )}
        </div>
        {!finished && elapsed > 120_000 && (
          <p className="mt-2 flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-400" role="status">
            <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {elapsed > 240_000
              ? "This is taking longer than usual. It's still working; if it stops, you'll see why here, and the parts it finished are kept."
              : `Taking longer than usual: ${query} has more to read or check than most apps. Usually done within 4 minutes.`}
          </p>
        )}
        <p className="sr-only" aria-live="polite">
          {view.done
            ? "The guide is ready."
            : view.error
              ? view.error.message
              : current
                ? STAGES[currentIndex].label
                : ""}
        </p>
      </header>

      {view.error && (
        <RunRecovery
          query={view.started?.type === "run.started" ? view.started.query : ""}
          inputs={view.started?.type === "run.started" ? view.started.inputs : {}}
          stage={DOING[view.error.stage] ?? "building the guide"}
          message={view.error.message}
          suggestions={view.error.suggestions}
          notFound={view.error.code === "not_found"}
        />
      )}

      <section aria-label="What the agent is doing">
        <button
          type="button"
          onClick={() => setFeedOpen((o) => !o)}
          aria-expanded={feedOpen}
          aria-controls="run-feed"
          className="flex w-full items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className={`min-w-0 flex-1 truncate ${finished ? "text-muted-foreground" : "run-shimmer"}`}>
            {finished
              ? view.error
                ? `Stopped${summary ? ` after it ${summary}` : ""}`
                : summary
                  ? summary[0].toUpperCase() + summary.slice(1)
                  : "Done"
              : nowLine}
          </span>
          {view.feed.length > 0 && (
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {feedOpen ? "Hide" : `All ${view.feed.length}`}
            </span>
          )}
          <ChevronDown
            className={`size-4 shrink-0 text-muted-foreground transition-transform ${feedOpen ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
        {feedOpen && (
          <ol
            id="run-feed"
            ref={feedRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
            }}
            className="mt-2 max-h-80 divide-y overflow-auto rounded-lg border text-sm"
          >
            {view.feed.map((f, i) => (
              <li key={i} className="flex gap-2 px-3 py-1.5">
                {f.kind !== "note" && <span className="shrink-0 text-muted-foreground">{VERB[f.kind]}</span>}
                {f.url ? (
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 truncate underline underline-offset-2"
                    title={f.url}
                  >
                    {f.text}
                  </a>
                ) : (
                  <span className={`min-w-0 truncate ${f.kind === "note" ? "text-muted-foreground" : ""}`}>
                    {f.text}
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <ol className="space-y-3" aria-label="Stages">
        {STAGES.map((s, i) => {
          const state =
            view.done || i < currentIndex
              ? "done"
              : i === currentIndex
                ? view.error
                  ? "stopped"
                  : "active"
                : "waiting";
          const begin = view.startOf.get(s.key);
          const end = stageEnd(i);
          return (
            <li key={s.key} className="flex gap-3">
              <span
                className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                  state === "done"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : state === "active"
                      ? "run-step-active border-foreground font-semibold text-foreground"
                      : state === "stopped"
                        ? "border-destructive bg-destructive text-white"
                        : "text-muted-foreground"
                }`}
                aria-hidden="true"
              >
                {state === "done" ? (
                  <Check className="size-3.5" />
                ) : state === "stopped" ? (
                  <X className="size-3.5" />
                ) : (
                  i + 1
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`flex justify-between gap-3 ${state === "waiting" ? "text-muted-foreground" : "font-medium"}`}
                >
                  <span>{s.label}</span>
                  {begin !== undefined && state === "done" && end !== undefined && (
                    <span className="text-sm font-normal text-muted-foreground tabular-nums">{secs(end - begin)}</span>
                  )}
                </p>
                {state === "active" && latest && <p className="text-sm text-muted-foreground">{latest}</p>}
                {s.key === "research" && view.research && (
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {view.research.sources} pages read · {view.research.notes} facts kept ({view.research.official}{" "}
                    official) · {view.research.probes} endpoint probes
                  </p>
                )}
                {s.key === "selfcheck" && view.toCheck > 0 && (
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-emerald-600 transition-[width] duration-500"
                        style={{ width: `${Math.min(100, (view.checked / view.toCheck) * 100)}%` }}
                      />
                    </div>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {view.checked} of {view.toCheck} claims checked
                      {view.checked > 0 &&
                        ` · ${view.tally.confirmed ?? 0} confirmed, ${view.tally.corrected ?? 0} corrected, ${(view.tally.downgraded ?? 0) + (view.tally.unknown ?? 0)} hedged`}
                    </p>
                  </div>
                )}
                {s.key === "compose" && view.written && (
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {view.written.steps} steps{view.written.code ? ", with generated code" : ""}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {view.steps.length > 0 && (
        <section aria-label="The guide taking shape">
          <h2 className="text-sm font-medium text-muted-foreground">The guide taking shape</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {/* As in the finished guide: generated guides leave out Composio steps. */}
            {view.steps
              .filter((st) => !/composio/i.test(st.title))
              .map((st, i) => (
                <li
                  key={st.id}
                  className={`rounded-lg border p-3 text-sm ${view.done ? "" : "motion-safe:animate-pulse"}`}
                  style={view.done ? undefined : { animationDelay: `${(i % 6) * 150}ms` }}
                >
                  <span className="block text-xs text-muted-foreground">
                    {OWNER[draftOwner(st.title, st.owner)] ?? st.owner}
                  </span>
                  <span className="font-medium">{st.title}</span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {view.done && (
        <p className="rounded-lg border border-emerald-600/40 bg-emerald-600/5 p-4 text-sm">
          The guide is ready
          {view.done.partial && " (some parts weren't researched in time)"}. Opening it…{" "}
          <Link href={`/guides/${view.done.slug}`} className="font-medium underline underline-offset-2">
            Open now
          </Link>
        </p>
      )}
    </div>
  );
}
