"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RunEvent } from "@/lib/schema/events";

/**
 * Live run view (A8): the activity feed, sections as they are drafted and
 * the self-check results. Reloading replays the stored events and continues.
 * Unstyled beyond shadcn defaults; the guide page arrives in M4.
 */
const TYPES = ["run.started", "activity", "section.ready", "claim.checked", "run.done", "run.error"] as const;

export function RunView({ runId }: { runId: string }) {
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [connection, setConnection] = useState<"open" | "closed" | "error">("open");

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
    const checks = new Map<string, string>();
    for (const e of events) if (e.type === "claim.checked") checks.set(e.claimId, e.status);
    const counts: Record<string, number> = {};
    for (const s of checks.values()) counts[s] = (counts[s] ?? 0) + 1;
    return {
      started: events.find((e) => e.type === "run.started"),
      activity: events.filter((e) => e.type === "activity"),
      sections: events.filter((e) => e.type === "section.ready"),
      counts,
      done: events.find((e) => e.type === "run.done"),
      error: events.find((e) => e.type === "run.error"),
    };
  }, [events]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {view.started?.type === "run.started" ? view.started.query : "Run"}
        </h1>
        <Badge variant={view.error ? "destructive" : view.done ? "default" : "secondary"}>
          {view.error ? "Stopped" : view.done ? "Done" : connection === "error" ? "Reconnecting…" : "Running"}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-1 text-sm" aria-live="polite">
            {view.activity.map((e, i) =>
              e.type === "activity" ? (
                <li key={i}>
                  <span className="text-muted-foreground">{e.stage}</span> · {e.message}
                  {e.detail && <span className="block pl-4 text-xs text-muted-foreground">{e.detail}</span>}
                </li>
              ) : null,
            )}
          </ol>
        </CardContent>
      </Card>

      {view.sections.map((e, i) =>
        e.type === "section.ready" ? (
          <Card key={i}>
            <CardHeader>
              <CardTitle>Drafted: {e.section.split(",").join(", ")}</CardTitle>
            </CardHeader>
            <CardContent>
              <details>
                <summary className="cursor-pointer text-sm text-muted-foreground">Draft (unchecked)</summary>
                <pre className="mt-2 max-h-96 overflow-auto text-xs">{JSON.stringify(e.data, null, 2)}</pre>
              </details>
            </CardContent>
          </Card>
        ) : null,
      )}

      {Object.keys(view.counts).length > 0 && (
        <p className="text-sm">
          Self-check:{" "}
          {Object.entries(view.counts)
            .map(([k, v]) => `${v} ${k === "unknown" ? "not checked" : k}`)
            .join(", ")}
        </p>
      )}
      {view.done?.type === "run.done" && (
        <p className="text-sm">
          Guide ready
          {view.done.partial && " (partial: some sections were not researched in time)"}:{" "}
          <Link
            href={`/guides/${view.done.slug}/v/${view.done.version}`}
            className="font-medium underline underline-offset-2"
          >
            open the guide
          </Link>
          .
        </p>
      )}
      {view.error?.type === "run.error" && <p className="text-sm text-destructive">{view.error.message}</p>}

      <Card aria-label="Guide copilot">
        <CardHeader>
          <CardTitle>Guide copilot</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p aria-live="polite">
            {view.done?.type === "run.done"
              ? "The guide is ready. Open it to ask questions, say where you are, or have notes drafted."
              : view.error
                ? "The run stopped, so there's no guide to ask about yet."
                : `Narrating: ${latestActivity(view.activity) ?? "starting…"}`}
          </p>
          <label htmlFor="run-copilot-input" className="sr-only">
            Message the guide copilot
          </label>
          <input
            id="run-copilot-input"
            disabled
            placeholder={view.done ? "Ask on the guide page" : "Questions open when the guide is ready"}
            className="h-9 w-full rounded-md border bg-muted/40 px-2 text-sm"
          />
        </CardContent>
      </Card>
    </div>
  );
}

function latestActivity(activity: RunEvent[]): string | undefined {
  const last = activity.at(-1);
  return last?.type === "activity" ? last.message : undefined;
}
