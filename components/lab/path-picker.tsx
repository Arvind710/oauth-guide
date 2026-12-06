"use client";

import { cn } from "cn";
import { short, type LabInputs } from "@/lib/lab/templates";
import { validChoice, type PathChoice } from "@/lib/lab/path";
import type { LabGuide } from "@/lib/schema/guide-v2";

const TIER_STYLE = {
  "non-sensitive": "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  sensitive: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  restricted: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
} as const;

const TIER_MEANS = {
  "non-sensitive": "No scope review.",
  sensitive: "Public launch needs Google's verification.",
  restricted: "Public launch needs verification and a yearly third-party security assessment.",
} as const;

/** The four path decisions (step 1–4 of the timeline), as controls that drive the whole page. */
export function PathPicker({
  guide,
  choice,
  inputs,
  onChoice,
  onInputs,
}: {
  guide: LabGuide;
  choice: PathChoice;
  inputs: LabInputs;
  onChoice: (c: PathChoice) => void;
  onInputs: (i: LabInputs) => void;
}) {
  const valid = validChoice(choice);
  const toggle = (scope: string) => {
    const scopes = inputs.scopes.includes(scope) ? inputs.scopes.filter((s) => s !== scope) : [...inputs.scopes, scope];
    onInputs({ ...inputs, scopes }); // the tier follows from the scopes (computed by the parent)
  };
  return (
    <section aria-labelledby="path-h" className="rounded-lg border bg-muted/30 p-4">
      <h2 id="path-h" className="text-lg font-semibold">
        Start here: three questions about your app
      </h2>
      <p className="text-sm text-muted-foreground">
        Your answers decide which steps you need. The map, the times and the step list below all change to match.
      </p>
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        <Radio
          legend="Whose Google account will own the app?"
          value={choice.account}
          onChange={(account) => onChoice({ ...choice, account })}
          options={[
            ["personal", "Personal Google account"],
            ["workspace", "Google Workspace account"],
          ]}
        />
        <Radio
          legend="Who will connect?"
          value={choice.audience}
          onChange={(audience) => onChoice({ ...choice, audience })}
          options={[
            ["testing", "Testers only (up to 100)"],
            ["internal", "My organisation only"],
            ["public", "Anyone (public launch)"],
          ]}
        />
        <fieldset>
          <legend className="text-sm font-medium">What does your agent need to do with Gmail?</legend>
          <div className="mt-1.5 space-y-1">
            {guide.scopes.map((s) => (
              <label key={s.scope} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={inputs.scopes.includes(s.scope)}
                  onChange={() => toggle(s.scope)}
                  className="size-4 accent-foreground"
                />
                <span>{s.label}</span>
                <code className="text-xs text-muted-foreground">{short(s.scope)}</code>
                <span className={cn("ml-auto rounded px-1.5 text-[11px] font-medium", TIER_STYLE[s.tier])}>
                  {s.tier}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="mt-3 text-sm" aria-live="polite">
        {!valid.ok ? (
          <span className="font-medium text-rose-700 dark:text-rose-300">{valid.reason}</span>
        ) : (
          <>
            Google rates this access as{" "}
            <span className={cn("rounded px-1.5 font-medium", TIER_STYLE[choice.tier])}>{choice.tier}</span>.{" "}
            {TIER_MEANS[choice.tier]}
            {choice.audience !== "public" && choice.tier !== "non-sensitive" && " It doesn't apply to your audience."}
          </>
        )}
      </p>
    </section>
  );
}

function Radio<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-1.5 space-y-1">
        {options.map(([v, label]) => (
          <label key={v} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={legend}
              checked={value === v}
              onChange={() => onChange(v)}
              className="size-4 accent-foreground"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
