"use client";

import { Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { RunEvent } from "@/lib/schema/events";

/**
 * Live run view (A8): watch the agent build a guide. A stage tracker with the
 * time each stage took, live counts (sources read, claims checked), and the
 * guide's steps appearing as they are drafted. Reloading replays the stored
 * events and continues. When the guide is ready, the page opens it.
 */
const TYPES = [
  "run.started",
  "activity",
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

const OWNER: Record<string, string> = {
  agent: "Your agent",
  developer: "You",
  provider: "Provider",
  customer_admin: "Customer admin",
};

const secs = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
};

export function RunView({ runId }: { runId: string }) {
  const router = useRouter();
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [connection, setConnection] = useState<"open" | "closed" | "error">("open");
  const [mountedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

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
    source.onerror = () => setConnection((c) => (c === "closed" ? c : "error"));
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
    return {
      started,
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
      endAt: (() => {
        const last = activity.at(-1);
        return last?.at ? Date.parse(last.at) : undefined;
      })(),
    };
  }, [events, mountedAt]);

  const finished = !!view.done || !!view.error;
  useEffect(() => {
    if (finished) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [finished]);

  // Open the guide a moment after it's ready.
  useEffect(() => {
    if (!view.done) return;
    const t = setTimeout(() => router.push(`/guides/${view.done!.slug}`), 2500);
    return () => clearTimeout(t);
  }, [view.done, router]);

  const current = STAGES.findLast((s) => view.startOf.has(s.key))?.key;
  const currentIndex = current ? STAGES.findIndex((s) => s.key === current) : -1;
  const stageEnd = (i: number) =>
    STAGES.slice(i + 1)
      .map((s) => view.startOf.get(s.key))
      .find((t) => t !== undefined) ?? (finished ? view.endAt : undefined);
  const latest = view.activity.at(-1)?.message;
  const elapsed = (finished ? (view.endAt ?? now) : now) - view.startAt;
  const query = view.started?.type === "run.started" ? view.started.query : "your app";

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-muted-foreground">
          {view.error ? "Stopped" : view.done ? "Done" : connection === "error" ? "Reconnecting…" : "Building a guide"}{" "}
          · <span className="tabular-nums">{secs(elapsed)}</span>
          {!finished && " · usually 2 to 4 minutes"}
        </p>
        {!finished && elapsed > 120_000 && (
          <p className="mt-2 rounded-md border bg-muted/50 px-3 py-2 text-sm" role="status">
            {elapsed > 240_000
              ? "This is taking longer than usual. It's still working; if it stops, you'll see why here, and the parts it finished are kept."
              : "Taking longer than 2 minutes: this app has more to read or check than most. Usually done within 4."}
          </p>
        )}
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{query}</h1>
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

      <ol className="space-y-3" aria-label="Stages">
        {STAGES.map((s, i) => {
          const state =
            view.done || i < currentIndex ? "done" : i === currentIndex && !view.error ? "active" : "waiting";
          const begin = view.startOf.get(s.key);
          const end = stageEnd(i);
          return (
            <li key={s.key} className="flex gap-3">
              <span
                className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                  state === "done"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : state === "active"
                      ? "border-foreground"
                      : "text-muted-foreground"
                }`}
                aria-hidden="true"
              >
                {state === "done" ? (
                  <Check className="size-3.5" />
                ) : state === "active" ? (
                  <Loader2 className="size-3.5 motion-safe:animate-spin" />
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
            {view.steps.map((st, i) => (
              <li
                key={st.id}
                className={`rounded-lg border p-3 text-sm ${view.done ? "" : "motion-safe:animate-pulse"}`}
                style={view.done ? undefined : { animationDelay: `${(i % 6) * 150}ms` }}
              >
                <span className="block text-xs text-muted-foreground">{OWNER[st.owner] ?? st.owner}</span>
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
      {view.error && <p className="text-sm text-destructive">{view.error.message}</p>}
    </div>
  );
}
