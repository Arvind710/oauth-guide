"use client";

import { CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Circle, Pencil, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { applies, fmtMinutes } from "@/lib/lab/path";
import { DEFAULT_INPUTS, fill } from "@/lib/lab/templates";
import { OwnerChip } from "./owner";
import { useLab } from "./lab-context";
import { PathPicker } from "./path-picker";
import { SystemDiagram } from "./system-diagram";
import { Timeline } from "./timeline";

/**
 * The timeline guide: path picker → system diagram → what you need → your
 * details → where you are → every step. State lives in LabProvider.
 */
export function LabGuideView() {
  const { guide, choice, setChoice, inputs, setInputs } = useLab();

  return (
    <div className="space-y-10">
      <div id="path" className="scroll-mt-20">
        <PathPicker guide={guide} choice={choice} inputs={inputs} onChoice={setChoice} onInputs={setInputs} />
      </div>

      <div id="glance" className="scroll-mt-20">
        <SystemDiagram guide={guide} choice={choice} />
      </div>

      <HaveReady />

      <AppDetails />

      <NowBar />

      <Timeline />
    </div>
  );
}

/** What to have before starting; each item explains in place how to get it, without leaving the page. */
function HaveReady() {
  const { guide, choice, inputs, steps, number, done, goTo } = useLab();
  const prereqs = guide.prerequisites.filter((p) => applies(p.when, choice));
  return (
    <section id="before" aria-labelledby="before-h" className="scroll-mt-20">
      <h2 id="before-h" className="text-xl font-semibold">
        Have these ready
      </h2>
      <p className="text-sm text-muted-foreground">
        You&apos;ll need each of these during the steps. Open one to see how to get it.
      </p>
      <ul className="mt-3 divide-y rounded-lg border">
        {prereqs.map((p) => {
          const step = p.stepId ? steps.find((s) => s.id === p.stepId) : undefined;
          const got = step && done.includes(step.id);
          return (
            <li key={p.id}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                    aria-hidden="true"
                  />
                  <span className="font-medium">{p.need}</span>
                  {got && <CheckCircle2 className="ml-auto size-4 text-emerald-600" aria-label="done" />}
                </summary>
                <div className="space-y-2 px-3 pb-3 pl-9 text-sm">
                  <p className="text-muted-foreground">{p.why}</p>
                  {step && (
                    <div className="rounded-md border p-2">
                      <p className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium">How to get it: step {number.get(step.id)}</span>
                        <OwnerChip owner={step.owner} />
                        <span className="text-muted-foreground">{fmtMinutes(step.time.activeMin)}</span>
                      </p>
                      <p className="mt-1">{step.title}</p>
                      {step.actions[0] && (
                        <p className="mt-1 text-muted-foreground">{fill(step.actions[0].do, inputs)}</p>
                      )}
                      <button
                        type="button"
                        onClick={() => goTo(step.id)}
                        className="mt-1 text-xs font-medium underline underline-offset-2"
                      >
                        Full instructions: go to step {number.get(step.id)}
                      </button>
                    </div>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const EXAMPLE_FIELDS = ["appName", "domain", "supportEmail", "redirectUri", "purpose"] as const;

/**
 * The developer's app details, typed once and used everywhere. Open while
 * they are still the examples; once changed, folded to one line so the
 * steps move up.
 */
function AppDetails() {
  const { inputs, setInputs } = useLab();
  const [editing, setEditing] = useState(false);
  const isExample = EXAMPLE_FIELDS.every((k) => inputs[k] === DEFAULT_INPUTS[k]);
  const open = editing || isExample;
  return (
    <section id="details" aria-labelledby="inputs-h" className="scroll-mt-20 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="inputs-h" className="text-lg font-semibold">
            Your app&apos;s details
          </h2>
          <p className="text-sm text-muted-foreground">
            Type these once. Every form value, code sample and email below uses them, so you can copy them as they are.
            Nothing leaves this browser.
          </p>
        </div>
        {!isExample && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(!editing)} aria-expanded={open}>
            {editing ? (
              "Done"
            ) : (
              <>
                <Pencil aria-hidden="true" /> Edit
              </>
            )}
          </Button>
        )}
      </div>
      {open ? (
        <>
          {isExample && (
            <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              These are examples. Replace them with your app&apos;s details and everything below updates.
            </p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2" onFocus={() => setEditing(true)}>
            <Field label="App name" value={inputs.appName} onChange={(appName) => setInputs({ ...inputs, appName })} />
            <Field
              label="Your domain"
              value={inputs.domain}
              onChange={(domain) => setInputs({ ...inputs, domain })}
              placeholder="example.com"
            />
            <Field
              label="Support email"
              value={inputs.supportEmail}
              onChange={(supportEmail) => setInputs({ ...inputs, supportEmail })}
            />
            <Field
              label="Redirect URI (where Google sends users back to your app)"
              value={inputs.redirectUri}
              onChange={(redirectUri) => setInputs({ ...inputs, redirectUri })}
            />
            <div className="sm:col-span-2">
              <Field
                label="What your agent does with Gmail (one sentence, after the app name)"
                value={inputs.purpose}
                onChange={(purpose) => setInputs({ ...inputs, purpose })}
              />
            </div>
          </div>
        </>
      ) : (
        <p className="mt-2 truncate font-mono text-xs text-muted-foreground">
          {[inputs.appName, inputs.domain, inputs.supportEmail, inputs.redirectUri].filter(Boolean).join(" · ")}
        </p>
      )}
    </section>
  );
}

/** Where you are: the current step, previous and next, progress, and controls. */
function NowBar() {
  const { steps, done, current, number, goTo, expandAll, collapseAll, shareUrl } = useLab();
  const [copied, setCopied] = useState(false);
  const doneHere = steps.filter((s) => done.includes(s.id)).length;
  const i = current ? steps.findIndex((s) => s.id === current) : -1;
  const cur = i >= 0 ? steps[i] : undefined;
  return (
    <div className="sticky top-14 z-10 -mx-2 space-y-1.5 rounded-md border bg-background/95 px-3 py-2 text-sm backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {cur ? (
          <>
            <Circle className="size-4" aria-hidden="true" />
            <span className="min-w-0 truncate">
              Now:{" "}
              <button type="button" onClick={() => goTo(cur.id)} className="font-medium underline underline-offset-2">
                step {number.get(cur.id)} · {cur.title}
              </button>
            </span>
          </>
        ) : (
          <>
            <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
            <span className="font-medium">Every step you need is done.</span>
          </>
        )}
        <span className="ml-auto flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={expandAll}>
            <ChevronDown aria-hidden="true" /> Expand all
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={collapseAll}>
            <ChevronUp aria-hidden="true" /> Collapse all
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(shareUrl()).catch(() => undefined);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            <Share2 aria-hidden="true" /> <span aria-live="polite">{copied ? "Link copied" : "Share progress"}</span>
          </Button>
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>
          {doneHere} of {steps.length} done
        </span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <span
            className="block h-full bg-emerald-600 transition-all"
            style={{ width: `${(doneHere / Math.max(steps.length, 1)) * 100}%` }}
          />
        </span>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <Input className="mt-1" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
