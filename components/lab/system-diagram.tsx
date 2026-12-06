"use client";

import { AlertTriangle, Clock, Hourglass, ListChecks, User } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { fmtDays, fmtMinutes, stepsFor, summarize, type PathChoice } from "@/lib/lab/path";
import { OWNERS, type LabGuide, type LabOwner, type LabStep } from "@/lib/schema/guide-v2";
import { OWNER } from "./owner";

const EFFORT_DOTS = { none: 0, low: 1, medium: 2, high: 3 } as const;
/** Working minutes per day, to put hands-on time and waiting on one calendar axis. */
const WORKDAY_MIN = 6 * 60;

/**
 * The whole path at a glance (NewP idea 4): totals for the chosen path, a
 * swimlane of every step by who does it, and a calendar bar showing where the
 * time goes. Selecting a node shows its time, effort and blockers; "Go to
 * step" jumps to it in the timeline. Everything is computed from the steps.
 */
export function SystemDiagram({ guide, choice }: { guide: LabGuide; choice: PathChoice }) {
  const phases = stepsFor(guide, choice);
  const sum = summarize(guide, choice);
  const lanes = OWNERS.filter((o) => sum.byOwner[o] > 0);
  const all = phases.flatMap((p) => p.steps);
  const [selectedId, setSelected] = useState<string | null>(null);
  const selected = all.find((s) => s.id === selectedId) ?? null;
  const number = new Map(all.map((s, i) => [s.id, i + 1]));

  const span = phases.flatMap((p, i) => {
    if (p.kind === "ongoing") return [];
    const active = p.steps.reduce<[number, number]>(
      (a, s) => [a[0] + s.time.activeMin[0], a[1] + s.time.activeMin[1]],
      [0, 0],
    );
    const wait = p.steps.reduce<[number, number]>(
      (a, s) => [a[0] + (s.time.waitDays?.[0] ?? 0), a[1] + (s.time.waitDays?.[1] ?? 0)],
      [0, 0],
    );
    return [
      { id: p.id, n: i + 1, kind: p.kind, title: p.title, active, wait, days: active[1] / WORKDAY_MIN + wait[1] },
    ];
  });
  const totalDays = span.reduce((n, s) => n + s.days, 0) || 1;

  return (
    <section aria-labelledby="diagram-h" className="space-y-5">
      <h2 id="diagram-h" className="text-xl font-semibold">
        The whole path at a glance
      </h2>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile
          icon={Clock}
          label="To a first working connection"
          value={fmtMinutes(sum.firstConnection.activeMin)}
          note="hands-on, no waiting: decide, set up, connect"
        />
        <Tile
          icon={Hourglass}
          label="To launch"
          value={
            choice.audience === "testing"
              ? "—"
              : sum.launch.waitDays[1]
                ? fmtDays(sum.launch.waitDays)
                : fmtMinutes(sum.launch.activeMin)
          }
          note={
            choice.audience === "testing"
              ? "testers only: nothing to launch"
              : sum.launch.waitDays[1]
                ? `waiting on others, plus ${fmtMinutes(sum.launch.activeMin)} of work`
                : "of work; no review on this path"
          }
        />
        <Tile
          icon={User}
          label="Only you"
          value={fmtMinutes(sum.youOnlyMin)}
          note={`${sum.byOwner["you-only"]} of ${sum.steps} steps; agents and this guide do the rest`}
        />
        <Tile
          icon={AlertTriangle}
          label="Known blockers"
          value={String(sum.blockers.length)}
          note={
            sum.blockers.length
              ? `in ${new Set(sum.blockers.map((b) => b.stepId)).size} steps, each with a fix`
              : "none on this path"
          }
          warn={sum.blockers.length > 0}
        />
      </dl>
      {sum.ongoing.activeMin[1] > 0 && (
        <p className="text-sm text-muted-foreground">
          After launch: {fmtMinutes(sum.ongoing.activeMin)} of upkeep
          {sum.ongoing.waitDays[1]
            ? `, and ${fmtDays(sum.ongoing.waitDays)} of waiting on re-verification or customers' admins`
            : ""}
          , mostly yearly or per customer (phase {phases.findIndex((p) => p.kind === "ongoing") + 1}).
        </p>
      )}

      <div>
        <p className="mb-1.5 text-sm font-medium">Where the calendar time goes, start to launch</p>
        <div
          className="flex h-9 w-full overflow-hidden rounded-md border"
          role="img"
          aria-label={span
            .map((s) => `${s.title}: ${fmtMinutes(s.active)} work, ${fmtDays(s.wait)} waiting`)
            .join("; ")}
        >
          {span.map((s, i) => (
            <div
              key={s.id}
              style={{ flexGrow: Math.max(s.days / totalDays, 0.05) }}
              className={cn(
                "flex min-w-0 basis-0 items-center justify-center border-r px-1 text-[11px] font-semibold last:border-r-0",
                s.wait[1] > 0
                  ? "bg-sky-200 text-sky-950 dark:bg-sky-900 dark:text-sky-50"
                  : i % 2
                    ? "bg-muted"
                    : "bg-muted/60",
              )}
              title={`${s.title}: ${fmtMinutes(s.active)} work, ${fmtDays(s.wait)} waiting`}
            >
              {s.n}
            </div>
          ))}
        </div>
        <ol className="mt-2 grid gap-x-4 gap-y-0.5 text-xs sm:grid-cols-2">
          {span.map((s) => (
            <li key={s.id}>
              <span className="font-semibold">{s.n}.</span> {s.title}: {fmtMinutes(s.active)} work
              {s.wait[1] > 0 && (
                <span className="font-medium text-sky-800 dark:text-sky-300">, {fmtDays(s.wait)} waiting</span>
              )}
              {s.kind === "parallel" && <span className="text-muted-foreground"> (alongside 3–4)</span>}
            </li>
          ))}
        </ol>
        <p className="mt-1 text-xs text-muted-foreground">
          Widths use the upper estimates, counting a working day as 6 hours. Blue is waiting on someone else.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[46rem] border-collapse text-sm">
          <caption className="sr-only">
            Every step on your path, by phase (columns) and by who does it (rows). Select a step for details.
          </caption>
          <thead>
            <tr className="border-b bg-muted/40">
              <th scope="col" className="w-28 p-2 text-left text-xs font-medium text-muted-foreground">
                Who
              </th>
              {phases.map((p, i) => (
                <th key={p.id} scope="col" className="p-2 text-left text-xs font-semibold">
                  <span className="text-muted-foreground">{i + 1}.</span> {p.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lanes.map((owner) => {
              const o = OWNER[owner];
              return (
                <tr key={owner} className="border-b last:border-b-0">
                  <th scope="row" className="p-2 text-left align-top text-xs font-medium">
                    <span className="inline-flex items-center gap-1">
                      <o.Icon className="size-3.5" aria-hidden="true" />
                      {o.lane}
                    </span>
                  </th>
                  {phases.map((p) => (
                    <td key={p.id} className="p-1.5 align-top">
                      <div className="flex flex-col gap-1.5">
                        {p.steps
                          .filter((s) => s.owner === owner)
                          .map((s) => (
                            <Node
                              key={s.id}
                              step={s}
                              n={number.get(s.id)!}
                              active={s.id === selectedId}
                              onSelect={() => setSelected(s.id === selectedId ? null : s.id)}
                            />
                          ))}
                      </div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div aria-live="polite">
        {selected ? <Detail step={selected} n={number.get(selected.id)!} /> : <Legend owners={lanes} />}
      </div>
    </section>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  note,
  warn,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
  note: string;
  warn?: boolean;
}) {
  return (
    <div className="rounded-lg border p-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className={cn("size-3.5", warn && "text-rose-600")} aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
      <dd className="text-xs text-muted-foreground">{note}</dd>
    </div>
  );
}

function Node({ step, n, active, onSelect }: { step: LabStep; n: number; active: boolean; onSelect: () => void }) {
  const blocker = step.pitfalls.some((p) => p.blocker);
  const wait = step.time.waitDays?.[1] ? ` · ${fmtDays(step.time.waitDays)}` : "";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "w-full rounded-md border-l-4 px-2 py-1 text-left text-xs transition-shadow hover:shadow-sm focus-visible:outline-2 focus-visible:outline-ring",
        OWNER[step.owner].node,
        active && "ring-2 ring-ring",
      )}
    >
      <span className="flex items-start justify-between gap-1">
        <span className="font-medium">
          <span className="text-muted-foreground">{n}.</span> {step.short}
        </span>
        {blocker && (
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-600" aria-label="has a known blocker" />
        )}
      </span>
      <span className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>
          {fmtMinutes(step.time.activeMin)}
          {wait}
        </span>
        <Effort level={step.effort} />
      </span>
    </button>
  );
}

function Effort({ level }: { level: LabStep["effort"] }) {
  const n = EFFORT_DOTS[level];
  return (
    <span className="inline-flex gap-0.5" aria-label={`effort ${level}`} title={`Effort: ${level}`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={cn("size-1.5 rounded-full", i <= n ? "bg-foreground/70" : "bg-foreground/15")} />
      ))}
    </span>
  );
}

function Detail({ step, n }: { step: LabStep; n: number }) {
  const blockers = step.pitfalls.filter((p) => p.blocker);
  return (
    <div className={cn("rounded-lg border-l-4 p-4", OWNER[step.owner].node)}>
      <p className="text-xs text-muted-foreground">
        Step {n} · {OWNER[step.owner].label}
        {step.ownerWhy ? `: ${step.ownerWhy}` : ""}
      </p>
      <p className="mt-1 font-semibold">{step.title}</p>
      <p className="mt-1 text-sm">{step.why}</p>
      <p className="mt-2 text-sm">
        <strong>Time:</strong> {fmtMinutes(step.time.activeMin)} hands-on
        {step.time.waitDays?.[1] ? `, then ${fmtDays(step.time.waitDays)} waiting` : ""} · <strong>Effort:</strong>{" "}
        {step.effort}
        <span className="text-muted-foreground"> ({step.time.basis})</span>
      </p>
      {blockers.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {blockers.map((b) => (
            <li key={b.what} className="flex gap-1.5">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-600" aria-hidden="true" />
              <span>
                <strong>Blocker:</strong> {b.what} <strong>Fix:</strong> {b.fix}
              </span>
            </li>
          ))}
        </ul>
      )}
      <a
        href={`#step-${step.id}`}
        className="mt-3 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-2"
      >
        <ListChecks className="size-4" aria-hidden="true" />
        Go to step {n}
      </a>
    </div>
  );
}

function Legend({ owners }: { owners: LabOwner[] }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span>Select a step for its time, effort and blockers.</span>
      {owners.map((o) => {
        const x = OWNER[o];
        return (
          <span key={o} className="inline-flex items-center gap-1">
            <span className={cn("size-3 rounded-sm border-l-4", x.node)} />
            {x.label}
          </span>
        );
      })}
      <span className="inline-flex items-center gap-1">
        <AlertTriangle className="size-3.5 text-rose-600" aria-hidden="true" />
        known blocker
      </span>
      <span className="inline-flex items-center gap-1">
        <Effort level="medium" /> effort
      </span>
    </p>
  );
}
