"use client";

import { cn } from "cn";
import { fmtDays, fmtMinutes, stepsFor, type Answers } from "@/lib/lab/path";
import { schedule } from "@/lib/lab/schedule";
import type { LabGuide } from "@/lib/schema/guide-v2";
import { useLab } from "./lab-context";

const pct = (days: number, axis: number) => `${(days / axis) * 100}%`;
const STRIPES =
  "bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,var(--color-muted-foreground)_4px,var(--color-muted-foreground)_5px)] opacity-40";

/**
 * Where the time goes: one row per phase on a shared calendar axis (hours,
 * days or weeks, picked from the length). Work is solid, waiting on someone
 * else is pale blue, upkeep after launch is striped. A phase you can start now
 * overlaps the others from the start. Each row jumps to its phase.
 */
export function PhaseChart({ guide, choice }: { guide: LabGuide; choice: Answers }) {
  const { current } = useLab();
  const s = schedule(stepsFor(guide, choice));
  const here = current ? s.rows.find((r) => r.stepIds.includes(current))?.id : undefined;
  const jump = (id: string) =>
    document.getElementById(`phase-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div>
      <p className="mb-2 text-sm font-medium">Where the time goes, from start to running in production</p>

      <div className="hidden grid-cols-[15rem_1fr] gap-3 px-2 sm:grid" aria-hidden="true">
        <span />
        <div className="relative h-4 text-[11px] text-muted-foreground">
          {s.ticks.map((t, i) => (
            <span
              key={t.at}
              className={cn("absolute top-0 whitespace-nowrap", i > 0 && "-translate-x-1/2")}
              style={{ left: pct(t.at, s.axis) }}
            >
              {t.label}
            </span>
          ))}
        </div>
      </div>

      <ol className="space-y-0.5">
        {s.rows.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => jump(r.id)}
              className={cn(
                "grid w-full grid-cols-1 items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 text-left hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[15rem_1fr]",
                here === r.id && "bg-muted/60",
              )}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span className="truncate">
                    <span className="text-muted-foreground">{r.n}.</span> {r.title}
                  </span>
                  {here === r.id && (
                    <span className="shrink-0 rounded bg-foreground px-1.5 text-[10px] font-semibold text-background">
                      You&apos;re here
                    </span>
                  )}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {fmtMinutes(r.active)} work
                  {r.wait[1] > 0 && (
                    <span className="text-sky-800 dark:text-sky-300"> · {fmtDays(r.wait)} waiting</span>
                  )}
                  {r.alongside && ` · alongside ${r.alongside[0]}–${r.alongside[1]}`}
                  {r.kind === "ongoing" && " · after launch, recurring"}
                </span>
              </span>
              <span className="relative block h-5" aria-hidden="true">
                {s.ticks.map((t) => (
                  <span key={t.at} className="absolute inset-y-0 w-px bg-border" style={{ left: pct(t.at, s.axis) }} />
                ))}
                {r.kind === "ongoing" ? (
                  <span
                    className={cn("absolute inset-y-0.5 right-0 rounded-sm", STRIPES)}
                    style={{ left: pct(r.start, s.axis) }}
                  />
                ) : (
                  <>
                    {r.waiting > 0 && (
                      <span
                        className="absolute inset-y-0.5 rounded-sm bg-sky-200 dark:bg-sky-900"
                        style={{ left: pct(r.start + r.work, s.axis), width: pct(r.waiting, s.axis) }}
                      />
                    )}
                    <span
                      className="absolute inset-y-0.5 min-w-1.5 rounded-sm bg-zinc-600 dark:bg-zinc-300"
                      style={{ left: pct(r.start, s.axis), width: pct(r.work, s.axis) }}
                    />
                  </>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-zinc-600 dark:bg-zinc-300" aria-hidden="true" /> Work (6 hours a day)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-sky-200 dark:bg-sky-900" aria-hidden="true" /> Waiting on someone
          else
        </span>
        {s.rows.some((r) => r.kind === "ongoing") && (
          <span className="inline-flex items-center gap-1.5">
            <span className={cn("h-2.5 w-4 rounded-sm", STRIPES)} aria-hidden="true" /> Upkeep after launch
          </span>
        )}
        <span>Bars use the upper estimates. Select a phase to go to it.</span>
      </p>
    </div>
  );
}
