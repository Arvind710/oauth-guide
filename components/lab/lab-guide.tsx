"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { applies, DEFAULT_CHOICE, stepsFor, tierOf, type PathChoice } from "@/lib/lab/path";
import { DEFAULT_INPUTS, type LabInputs } from "@/lib/lab/templates";
import type { LabGuide } from "@/lib/schema/guide-v2";
import { PathPicker } from "./path-picker";
import { SystemDiagram } from "./system-diagram";
import { Timeline } from "./timeline";
import { usePersistent } from "./use-persistent";

const NO_DONE: string[] = [];
const STORED_CHOICE = { account: DEFAULT_CHOICE.account, audience: DEFAULT_CHOICE.audience };

/**
 * The timeline guide: path picker → system diagram → what you need → your
 * details → every step. Choices, details and progress stay in this browser
 * (localStorage); nothing is sent anywhere.
 */
export function LabGuideView({ guide }: { guide: LabGuide }) {
  const [stored, setStored] = usePersistent(`lab:${guide.slug}:choice`, STORED_CHOICE);
  const [inputs, setInputs] = usePersistent<LabInputs>(`lab:${guide.slug}:inputs`, DEFAULT_INPUTS);
  const [done, setDone] = usePersistent<string[]>(`lab:${guide.slug}:done`, NO_DONE);
  const choice: PathChoice = { ...stored, tier: tierOf(guide, inputs.scopes) };
  const steps = stepsFor(guide, choice).flatMap((p) => p.steps);
  const doneHere = steps.filter((s) => done.includes(s.id)).length;
  const prereqs = guide.prerequisites.filter((p) => applies(p.when, choice));

  return (
    <div className="space-y-10">
      <PathPicker
        guide={guide}
        choice={choice}
        inputs={inputs}
        onChoice={(c) => setStored({ account: c.account, audience: c.audience })}
        onInputs={setInputs}
      />

      <SystemDiagram guide={guide} choice={choice} />

      <section aria-labelledby="before-h">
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

      <section aria-labelledby="inputs-h" className="rounded-lg border p-4">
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

      <div className="sticky top-14 z-10 -mx-2 flex items-center gap-3 rounded-md border bg-background/95 px-3 py-2 text-sm backdrop-blur">
        {doneHere === steps.length ? (
          <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
        ) : (
          <Circle className="size-4" aria-hidden="true" />
        )}
        <span>
          {doneHere} of {steps.length} steps done
        </span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <span
            className="block h-full bg-emerald-600 transition-all"
            style={{ width: `${(doneHere / Math.max(steps.length, 1)) * 100}%` }}
          />
        </span>
      </div>

      <Timeline guide={guide} choice={choice} inputs={inputs} done={done} onDone={setDone} />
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
