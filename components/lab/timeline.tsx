"use client";

import { AlertTriangle, CheckCircle2, ChevronRight, ExternalLink, LifeBuoy } from "lucide-react";
import { cn } from "cn";
import { ClaimText } from "@/components/guide/claim-text";
import { TagChip } from "@/components/guide/tag-chip";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { basisKind, stepDocLinks, type TimeBasis } from "@/lib/lab/evidence";
import { fmtDays, fmtMinutes, stepsFor } from "@/lib/lab/path";
import { fill } from "@/lib/lab/templates";
import { quoteLink } from "@/lib/text-fragment";
import type { LabStep } from "@/lib/schema/guide-v2";
import { AgentHandoff } from "./agent-handoff";
import { Artifacts } from "./artifacts";
import { useLab } from "./lab-context";
import { OWNER, OwnerChip, ownerLabel } from "./owner";
import { StepTiming } from "./step-timing";

/** The basis without the words the label already says ("Measured …:", "Estimate:"). */
const basisReason = (b: string) =>
  b
    .replace(/^(Measured[^:]*|Estimate, not measured|Estimate|From the source)[:.;]?\s*/i, "")
    .replace(/^./, (c) => c.toUpperCase()) || "No source gives a time for this step.";

const BASIS_LABEL: Record<TimeBasis, string> = {
  measured: "Time measured in our run",
  source: "Time from the source",
  estimate: "Time is our estimate",
};

/**
 * The end-to-end timeline (NewP idea 3): every step on the chosen path,
 * numbered as in the diagram. Each step is one line until opened; the first
 * unfinished step opens by itself, and "Did it work?" moves you on.
 */
export function Timeline() {
  const { guide, choice } = useLab();
  const phases = stepsFor(guide, choice);
  return (
    <section aria-labelledby="timeline-h" className="space-y-10">
      <h2 id="timeline-h" className="sr-only">
        Every step
      </h2>
      {phases.map((p, pi) => (
        <div key={p.id} id={`phase-${p.id}`} className="scroll-mt-40">
          <h3 className="text-lg font-semibold">
            <span className="text-muted-foreground">{pi + 1}.</span> {p.title}
          </h3>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">{p.summary}</p>
          <ol className="mt-4 border-l-2 border-border">
            {p.steps.map((s) => (
              <Step key={s.id} step={s} />
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}

function Step({ step }: { step: LabStep }) {
  const {
    guide,
    choice,
    filled,
    number,
    done: doneIds,
    isOpen,
    setOpen,
    toggleDone,
    confirm,
    current,
    helpWith,
    sourceChanged,
  } = useLab();
  const n = number.get(step.id)!;
  const done = doneIds.includes(step.id);
  const open = isOpen(step.id);
  const f = (t: string) => fill(t, filled);
  const byId = new Map(step.claims.map((c) => [c.id, c]));
  const expect = [...step.actions].reverse().find((a) => a.expect)?.expect;
  const blockers = step.pitfalls.filter((p) => p.blocker).length;
  const docs = stepDocLinks(step);
  const bodyId = `step-body-${step.id}`;
  return (
    <li id={`step-${step.id}`} className="relative scroll-mt-40 pb-6 pl-6 last:pb-2">
      <span
        className={cn(
          "absolute top-0 -left-[13px] flex size-6 items-center justify-center rounded-full border-2 bg-background text-xs font-semibold",
          done ? "border-emerald-600 text-emerald-700" : OWNER[step.owner].node,
          step.id === current && "ring-2 ring-primary/40",
        )}
        aria-hidden="true"
      >
        {done ? <CheckCircle2 className="size-4" /> : n}
      </span>
      <h4 className="text-base font-semibold">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(step.id, !open)}
          className="group flex w-full items-start gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ChevronRight
            className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")}
            aria-hidden="true"
          />
          <span className={cn(done && "text-muted-foreground line-through")}>
            <span className="sr-only">Step {n}: </span>
            {step.title}
          </span>
          {step.id === current && (
            <span className="ml-1 shrink-0 rounded-full bg-primary px-2 py-0.5 text-[0.7rem] font-medium text-primary-foreground">
              You are here
            </span>
          )}
        </button>
      </h4>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-5 text-xs">
        <OwnerChip owner={step.owner} provider={guide.provider} />
        <span className="rounded-full border px-2 py-0.5">{fmtMinutes(step.time.activeMin)}</span>
        {step.time.waitDays?.[1] ? (
          <span className="rounded-full border border-sky-600 px-2 py-0.5">wait {fmtDays(step.time.waitDays)}</span>
        ) : null}
        {step.notTried && (
          <span
            className="rounded-full border border-dashed border-muted-foreground/60 px-2 py-0.5 text-muted-foreground"
            title={step.notTried}
          >
            Not tried by us
          </span>
        )}
        {!open && blockers > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 px-2 py-0.5 text-rose-700 dark:text-rose-400">
            <AlertTriangle className="size-3" aria-hidden="true" /> {blockers} known blocker{blockers > 1 ? "s" : ""}
          </span>
        )}
        {open && <span className="rounded-full border px-2 py-0.5">effort: {step.effort}</span>}
        <span className="ml-auto inline-flex items-center gap-3">
          {open && !done && (
            <button
              type="button"
              onClick={() => helpWith(step.id)}
              className="inline-flex items-center gap-1 rounded px-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <LifeBuoy className="size-3.5" aria-hidden="true" /> Stuck?
            </button>
          )}
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={done}
              // Ticking the step you're on moves you to the next one; any other tick just records it.
              onChange={() => (!done && step.id === current ? confirm(step.id) : toggleDone(step.id))}
              className="size-4 accent-emerald-600"
            />
            Done
          </label>
        </span>
      </div>
      <div className="pl-5">
        <StepTiming step={step} done={done} open={open} />
      </div>
      {open && (
        <div id={bodyId} className="pl-5">
          <p className="mt-2 max-w-prose text-sm">{step.why}</p>
          {step.ownerWhy && (
            <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
              Why{" "}
              {step.owner === "provider"
                ? guide.provider
                : ownerLabel(OWNER[step.owner].label, guide.provider).toLowerCase()}
              : {step.ownerWhy}
            </p>
          )}
          {step.notTried && (
            <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Not tried by us</span>: {step.notTried}
            </p>
          )}
          <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{BASIS_LABEL[basisKind(step.time.basis)]}</span>:{" "}
            {basisReason(step.time.basis)}
          </p>

          {/* Where the step is done: the page to open first, the same on every step that has one. */}
          {step.links.length > 0 && (
            <p className="mt-3 flex max-w-prose flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {step.links.map((l) => (
                <a
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium hover:bg-muted"
                >
                  {l.label.startsWith("Open") ? l.label : `Open ${l.label}`}
                  <ExternalLink className="size-3" aria-hidden="true" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ))}
            </p>
          )}

          {step.actions.length > 0 && (
            <ol className="mt-3 max-w-prose list-decimal space-y-2 pl-5 text-sm marker:text-muted-foreground">
              {step.actions.map((a, i) => (
                <li key={i}>
                  {a.where && <span className="mr-1 rounded bg-muted px-1 font-mono text-xs">{a.where}</span>}
                  {f(a.do)}
                  {a.url && (
                    <>
                      {" "}
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2"
                      >
                        Open
                        <ExternalLink className="size-3" aria-hidden="true" />
                        <span className="sr-only">(opens in a new tab)</span>
                      </a>
                    </>
                  )}
                  {a.values && (
                    <dl className="mt-1.5 grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1 rounded-md border p-2 text-xs">
                      {a.values.map((v) => (
                        <Value key={v.field} field={v.field} value={f(v.value)} />
                      ))}
                    </dl>
                  )}
                  {a.expect && <p className="mt-1 text-xs text-muted-foreground">You should see: {f(a.expect)}</p>}
                </li>
              ))}
            </ol>
          )}

          {step.media.map((m) => (
            <figure key={m.file} className="mt-3 max-w-prose">
              {/* eslint-disable-next-line @next/next/no-img-element -- hands-on evidence, served as-is */}
              <img src={`/evidence/${m.file}`} alt={m.alt} loading="lazy" className="w-full rounded-md border" />
              <figcaption className="mt-1 text-xs text-muted-foreground">
                {m.caption} <TagChip tag="T" className="ml-1" /> <span className="ml-1">hands-on {m.ref}</span>
              </figcaption>
            </figure>
          ))}

          {step.pitfalls.length > 0 && (
            <div className="mt-3 max-w-prose rounded-md border border-rose-300 bg-rose-50/60 p-3 dark:border-rose-900 dark:bg-rose-950/30">
              <p className="text-sm font-medium">What can go wrong</p>
              <ul className="mt-1.5 space-y-2 text-sm">
                {step.pitfalls.map((p) => (
                  <li key={p.what}>
                    <span className="flex gap-1.5">
                      {p.blocker && (
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-600" aria-label="blocker" />
                      )}
                      <span>
                        {f(p.what)}
                        {p.error && (
                          <>
                            {" "}
                            <code className="rounded bg-background px-1 text-xs">{p.error}</code>
                          </>
                        )}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-muted-foreground">
                      <strong className="text-foreground">Fix:</strong> {f(p.fix)}
                      {p.claimIds
                        .filter((id) => byId.has(id))
                        .map((id) => (
                          <a
                            key={id}
                            href={`#claim-${id}`}
                            className="ml-1 align-[1px]"
                            aria-label={`evidence for this: ${byId.get(id)!.tag}`}
                          >
                            <TagChip tag={byId.get(id)!.tag} />
                          </a>
                        ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {step.agentTask && <AgentHandoff task={f(step.agentTask)} slug={guide.slug} stepId={step.id} />}

          {step.artifacts.length > 0 && (
            <div className="mt-3 max-w-3xl">
              <Artifacts keys={step.artifacts} guide={guide} filled={filled} answers={choice} />
            </div>
          )}

          {docs.length > 0 && (
            <ul className="mt-3 flex max-w-prose flex-wrap gap-x-4 gap-y-1 text-sm">
              {docs.map((l) => (
                <li key={l.url}>
                  <a
                    href={quoteLink(l.url, l.quote)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 underline underline-offset-2"
                  >
                    <span className="text-muted-foreground">{guide.provider} docs:</span> {l.title}
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          )}

          {step.claims.length > 0 && (
            <details className="mt-3 max-w-prose text-sm" open={step.claims.some((c) => c.tag === "?")}>
              <summary className="cursor-pointer text-muted-foreground">
                Evidence ({step.claims.length}): {[...new Set(step.claims.map((c) => c.tag))].join(" · ")}
                {step.claims.some((c) => sourceChanged.ids.has(c.id)) && (
                  <span className="ml-2 rounded bg-amber-100 px-1 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    a source has changed
                  </span>
                )}
              </summary>
              <p className="mt-1 text-xs text-muted-foreground">
                T tested · S official · R reported · I inferred · ? uncertain.{" "}
                <a href="#how-we-know" className="underline underline-offset-2">
                  What the tags mean
                </a>
              </p>
              <ul className="mt-2 space-y-2 border-l-2 pl-3">
                {step.claims.map((c) => (
                  <li key={c.id}>
                    <ClaimText
                      claim={c}
                      {...(sourceChanged.ids.has(c.id) && sourceChanged.checkedOn
                        ? { sourceChangedOn: sourceChanged.checkedOn }
                        : {})}
                    />
                  </li>
                ))}
              </ul>
            </details>
          )}

          {/* A check, not a second Done: only steps that say what you should see ask "Did it work?". */}
          {expect && !done && (
            <div className="mt-4 flex max-w-prose flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2 text-sm">
              <span className="w-full text-xs text-muted-foreground">Did it work? You should see: {f(expect)}</span>
              <Button type="button" size="sm" onClick={() => confirm(step.id)}>
                Yes, I see that
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => helpWith(step.id)}>
                No, something else
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Value({ field, value }: { field: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{field}</dt>
      <dd className="min-w-0 font-mono break-all">{value}</dd>
      <dd>
        <CopyButton label="Copy" text={value} variant="ghost" />
      </dd>
    </>
  );
}
