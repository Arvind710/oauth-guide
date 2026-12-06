"use client";

import { AlertTriangle, Info, ListChecks, X } from "lucide-react";
import { Popover } from "radix-ui";
import { useRef, useState } from "react";
import { cn } from "cn";
import { fmtDays, fmtMinutes, stepsFor, summarize, type Answers } from "@/lib/lab/path";
import { OWNERS, type LabGuide, type LabOwner, type LabStep } from "@/lib/schema/guide-v2";
import { useLab } from "./lab-context";
import { PhaseChart } from "./phase-chart";
import { OWNER, ownerLabel } from "./owner";

const EFFORT_DOTS = { none: 0, low: 1, medium: 2, high: 3 } as const;

/**
 * The whole path at a glance (NewP idea 4): totals for the chosen path, a
 * swimlane of every step by who does it, and a phase chart showing where the
 * time goes (phase-chart.tsx). Selecting a node shows its time, effort and blockers; "Go to
 * step" jumps to it in the timeline. Everything is computed from the steps.
 */
export function SystemDiagram({ guide, choice }: { guide: LabGuide; choice: Answers }) {
  const phases = stepsFor(guide, choice);
  const sum = summarize(guide, choice);
  const lanes = OWNERS.filter((o) => sum.byOwner[o] > 0);
  const all = phases.flatMap((p) => p.steps);
  const card = useStepCards();
  const number = new Map(all.map((s, i) => [s.id, i + 1]));

  return (
    <section aria-labelledby="diagram-h" className="space-y-5">
      <div>
        <h2 id="diagram-h" className="text-xl font-semibold">
          Your guide at a glance
        </h2>
        <p className="text-sm text-muted-foreground">
          Who does each step, how long it takes, and where people get stuck. Point at or tap a step for details.
        </p>
      </div>

      <PhaseChart guide={guide} choice={choice} />

      <Legend owners={lanes} provider={guide.provider} />
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[46rem] border-collapse text-sm">
          <caption className="sr-only">
            Every step you need, by stage (columns) and by who does it (rows). Point at or select a step for details.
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
                      {ownerLabel(o.lane, guide.provider)}
                    </span>
                  </th>
                  {phases.map((p) => (
                    <td key={p.id} className="p-1.5 align-top">
                      <div className="flex flex-col gap-1.5">
                        {p.steps
                          .filter((s) => s.owner === owner)
                          .map((s) => (
                            <Node key={s.id} step={s} n={number.get(s.id)!} card={card} hint={s.id === all[0]?.id} />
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
    </section>
  );
}

/**
 * Step cards: resting the mouse on a step for 400 ms previews its card (a
 * quick pass opens nothing); the card stays while the pointer is on the step
 * or the card. Clicking or tapping pins it until clicked again, Escape, × or
 * another step. One card at a time.
 */
const OPEN_DELAY = 400;
const CLOSE_DELAY = 200;

function useStepCards() {
  const [open, setOpen] = useState<{ id: string; pinned: boolean } | null>(null);
  const [seen, setSeen] = useState(false);
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clear = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
  };
  return {
    open,
    seen,
    hoverIn: (id: string) => {
      clear();
      if (open?.pinned) return;
      if (open) return setOpen({ id, pinned: false }); // moving between steps: switch at once
      openTimer.current = setTimeout(() => {
        setOpen({ id, pinned: false });
        setSeen(true);
      }, OPEN_DELAY);
    },
    hoverOut: () => {
      clear();
      if (open?.pinned) return;
      closeTimer.current = setTimeout(() => setOpen(null), CLOSE_DELAY);
    },
    keep: () => clearTimeout(closeTimer.current),
    toggle: (id: string) => {
      clear();
      setSeen(true);
      setOpen(open?.id === id && open.pinned ? null : { id, pinned: true });
    },
    close: () => {
      clear();
      setOpen(null);
    },
  };
}
type Cards = ReturnType<typeof useStepCards>;

function Node({ step, n, card, hint }: { step: LabStep; n: number; card: Cards; hint: boolean }) {
  const blocker = step.pitfalls.some((p) => p.blocker);
  const wait = step.time.waitDays?.[1] ? ` · ${fmtDays(step.time.waitDays)}` : "";
  const isOpen = card.open?.id === step.id;
  const pinned = isOpen && card.open!.pinned;
  const button = useRef<HTMLButtonElement>(null);
  return (
    <Popover.Root open={isOpen} onOpenChange={(o) => !o && card.close()}>
      <Popover.Anchor asChild>
        <button
          ref={button}
          type="button"
          onClick={() => card.toggle(step.id)}
          onPointerEnter={(e) => e.pointerType === "mouse" && card.hoverIn(step.id)}
          onPointerLeave={(e) => e.pointerType === "mouse" && card.hoverOut()}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={cn(
            "w-full cursor-pointer rounded-md border-l-4 px-2 py-1 text-left text-xs transition hover:-translate-y-px hover:shadow-sm focus-visible:outline-2 focus-visible:outline-ring",
            OWNER[step.owner].node,
            isOpen && "ring-2 ring-ring",
          )}
        >
          <span className="flex items-start justify-between gap-1">
            <span className="font-medium">
              <span className="text-muted-foreground">{n}.</span> {step.short}
            </span>
            {blocker ? (
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-600" aria-label="has a known blocker" />
            ) : hint && !card.seen ? (
              <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-label="details available" />
            ) : null}
          </span>
          <span className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              {fmtMinutes(step.time.activeMin)}
              {wait}
            </span>
            <Effort level={step.effort} />
          </span>
        </button>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          onPointerEnter={card.keep}
          onPointerLeave={(e) => e.pointerType === "mouse" && card.hoverOut()}
          onOpenAutoFocus={(e) => !pinned && e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (pinned) button.current?.focus();
          }}
          className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-lg border bg-popover text-popover-foreground shadow-lg outline-none"
        >
          <Detail step={step} n={n} onClose={card.close} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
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

function Detail({ step, n, onClose }: { step: LabStep; n: number; onClose: () => void }) {
  const { goTo, guide } = useLab();
  const provider = guide.provider;
  const blockers = step.pitfalls.filter((p) => p.blocker);
  return (
    <div className={cn("rounded-lg border-l-4 p-3 text-sm", OWNER[step.owner].node)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Step {n} · {ownerLabel(OWNER[step.owner].label, provider)}
          {step.ownerWhy ? `: ${step.ownerWhy}` : ""}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="-mt-1 -mr-1 rounded p-0.5 text-muted-foreground hover:text-foreground"
          aria-label="Close"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 font-semibold">{step.title}</p>
      <p className="mt-1">{step.why}</p>
      <p className="mt-2">
        <strong>Time:</strong> {fmtMinutes(step.time.activeMin)} hands-on
        {step.time.waitDays?.[1] ? `, then ${fmtDays(step.time.waitDays)} waiting` : ""} · <strong>Effort:</strong>{" "}
        {step.effort}
      </p>
      {blockers.length > 0 && (
        <ul className="mt-2 space-y-1">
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
      <button
        type="button"
        onClick={() => {
          onClose();
          goTo(step.id);
        }}
        className="mt-3 inline-flex items-center gap-1 font-medium underline underline-offset-2"
      >
        <ListChecks className="size-4" aria-hidden="true" />
        Go to step {n}
      </button>
    </div>
  );
}

function Legend({ owners, provider }: { owners: LabOwner[]; provider: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">Key:</span>
      {owners.map((o) => {
        const x = OWNER[o];
        return (
          <span key={o} className="inline-flex items-center gap-1">
            <span className={cn("size-3 rounded-sm border-l-4", x.node)} />
            {ownerLabel(x.label, provider)}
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
