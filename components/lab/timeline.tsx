"use client";

import { AlertTriangle, Bot, CheckCircle2, ExternalLink } from "lucide-react";
import { cn } from "cn";
import { ClaimText } from "@/components/guide/claim-text";
import { TagChip } from "@/components/guide/tag-chip";
import { CopyButton } from "@/components/site/copy-button";
import { fmtDays, fmtMinutes, stepsFor, type PathChoice } from "@/lib/lab/path";
import { fill, type LabInputs } from "@/lib/lab/templates";
import type { LabGuide, LabStep } from "@/lib/schema/guide-v2";
import { Artifacts } from "./artifacts";
import { OWNER, OwnerChip } from "./owner";

/** The end-to-end timeline (NewP idea 3): every step on the chosen path, numbered as in the diagram. */
export function Timeline({
  guide,
  choice,
  inputs,
  done,
  onDone,
}: {
  guide: LabGuide;
  choice: PathChoice;
  inputs: LabInputs;
  done: string[];
  onDone: (ids: string[]) => void;
}) {
  const phases = stepsFor(guide, choice);
  const number = new Map(phases.flatMap((p) => p.steps).map((s, i) => [s.id, i + 1]));
  return (
    <section aria-labelledby="timeline-h" className="space-y-10">
      <h2 id="timeline-h" className="sr-only">
        Every step
      </h2>
      {phases.map((p, pi) => (
        <div key={p.id}>
          <h3 className="text-lg font-semibold">
            <span className="text-muted-foreground">{pi + 1}.</span> {p.title}
          </h3>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">{p.summary}</p>
          <ol className="mt-4 border-l-2 border-border">
            {p.steps.map((s) => {
              const isDone = done.includes(s.id);
              return (
                <Step
                  key={s.id}
                  step={s}
                  n={number.get(s.id)!}
                  guide={guide}
                  inputs={inputs}
                  done={isDone}
                  onToggle={() => onDone(isDone ? done.filter((d) => d !== s.id) : [...done, s.id])}
                />
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}

function Step({
  step,
  n,
  guide,
  inputs,
  done,
  onToggle,
}: {
  step: LabStep;
  n: number;
  guide: LabGuide;
  inputs: LabInputs;
  done: boolean;
  onToggle: () => void;
}) {
  const f = (t: string) => fill(t, inputs);
  const byId = new Map(step.claims.map((c) => [c.id, c]));
  return (
    <li id={`step-${step.id}`} className="relative scroll-mt-32 pb-8 pl-6 last:pb-2">
      <span
        className={cn(
          "absolute top-0 -left-[13px] flex size-6 items-center justify-center rounded-full border-2 bg-background text-xs font-semibold",
          done ? "border-emerald-600 text-emerald-700" : OWNER[step.owner].node,
        )}
        aria-hidden="true"
      >
        {done ? <CheckCircle2 className="size-4" /> : n}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className={cn("text-base font-semibold", done && "text-muted-foreground line-through")}>
          <span className="sr-only">Step {n}: </span>
          {step.title}
        </h4>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
        <OwnerChip owner={step.owner} />
        <span className="rounded-full border px-2 py-0.5">{fmtMinutes(step.time.activeMin)}</span>
        {step.time.waitDays?.[1] ? (
          <span className="rounded-full border border-sky-600 px-2 py-0.5">wait {fmtDays(step.time.waitDays)}</span>
        ) : null}
        <span className="rounded-full border px-2 py-0.5">effort: {step.effort}</span>
        <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={done} onChange={onToggle} className="size-4 accent-emerald-600" />
          Done
        </label>
      </div>
      <p className="mt-2 max-w-prose text-sm">{step.why}</p>
      {step.ownerWhy && (
        <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
          Why {OWNER[step.owner].label.toLowerCase()}: {step.ownerWhy}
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

      {step.agentTask && (
        <div className="mt-3 max-w-prose rounded-md border border-violet-300 bg-violet-50/60 p-3 dark:border-violet-900 dark:bg-violet-950/30">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Bot className="size-4" aria-hidden="true" />
            Hand this to your agent
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Paste into a browser agent such as Claude in Chrome, signed in to your Google account. It stops for the
            parts only you should do.
          </p>
          <pre className="mt-2 overflow-auto rounded bg-background p-2 font-mono text-xs whitespace-pre-wrap">
            {f(step.agentTask)}
          </pre>
          <div className="mt-2">
            <CopyButton label="Copy task" text={f(step.agentTask)} />
          </div>
        </div>
      )}

      {step.artifacts.length > 0 && (
        <div className="mt-3 max-w-3xl">
          <Artifacts keys={step.artifacts} guide={guide} inputs={inputs} />
        </div>
      )}

      {step.links.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-3 text-sm">
          {step.links.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      )}

      {step.claims.length > 0 && (
        <details className="mt-3 max-w-prose text-sm" open={step.claims.some((c) => c.tag === "?")}>
          <summary className="cursor-pointer text-muted-foreground">
            Evidence ({step.claims.length}): {[...new Set(step.claims.map((c) => c.tag))].join(" · ")}
          </summary>
          <ul className="mt-2 space-y-2 border-l-2 pl-3">
            {step.claims.map((c) => (
              <li key={c.id}>
                <ClaimText claim={c} />
              </li>
            ))}
          </ul>
        </details>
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
