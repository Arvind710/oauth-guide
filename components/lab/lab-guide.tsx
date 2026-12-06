"use client";

import { CheckCircle2, ChevronDown, ChevronUp, Circle, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { applies } from "@/lib/lab/path";
import { useLab } from "./lab-context";
import { PathPicker } from "./path-picker";
import { SystemDiagram } from "./system-diagram";
import { Timeline } from "./timeline";

/**
 * The timeline guide: path picker → system diagram → what you need → your
 * details → where you are → every step. State lives in LabProvider.
 */
export function LabGuideView() {
  const { guide, choice, setChoice, inputs, setInputs, steps } = useLab();
  const prereqs = guide.prerequisites.filter((p) => applies(p.when, choice));

  return (
    <div className="space-y-10">
      <div id="path" className="scroll-mt-20">
        <PathPicker guide={guide} choice={choice} inputs={inputs} onChoice={setChoice} onInputs={setInputs} />
      </div>

      <div id="glance" className="scroll-mt-20">
        <SystemDiagram guide={guide} choice={choice} />
      </div>

      <section id="before" aria-labelledby="before-h" className="scroll-mt-20">
        <h2 id="before-h" className="text-xl font-semibold">
          Before you begin, have
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {prereqs.map((p) => (
            <li key={p.id} className="rounded-md border p-3 text-sm">
              <p className="font-medium">{p.need}</p>
              <p className="text-muted-foreground">
                {p.why}
                {p.stepId && steps.some((s) => s.id === p.stepId) && (
                  <>
                    {" "}
                    <a href={`#step-${p.stepId}`} className="underline underline-offset-2">
                      How
                    </a>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section id="details" aria-labelledby="inputs-h" className="scroll-mt-20 rounded-lg border p-4">
        <h2 id="inputs-h" className="text-lg font-semibold">
          Your details
        </h2>
        <p className="text-sm text-muted-foreground">
          Fill these once: every console value, code sample, draft and agent task below uses them. Kept in this browser
          only.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
            label="Redirect URI"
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
      </section>

      <NowBar />

      <Timeline />
    </div>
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
            <span className="font-medium">Every step on your path is done.</span>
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
