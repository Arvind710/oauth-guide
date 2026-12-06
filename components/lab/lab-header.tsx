"use client";

import { ArrowDown } from "lucide-react";
import { useLab } from "./lab-context";
import { LabShare } from "./lab-share";

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

/**
 * The top of the guide, in the developer's words: what they get, when it was
 * last checked against the provider's screens, how to use the page, and a
 * shortcut to where they left off. "Copy page" sits right of the title.
 */
export function LabHeader() {
  const { guide, current, number, steps, goTo } = useLab();
  const n = current ? number.get(current) : undefined;
  const started = current !== steps[0]?.id;
  return (
    <header>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 flex-1 text-3xl font-bold tracking-tight text-balance">
          {guide.headline ?? `${guide.product}: from zero to an approved OAuth app`}
        </h1>
        <div className="shrink-0 pt-1">
          <LabShare />
        </div>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Checked step by step in {guide.provider}&apos;s console on {longDate(guide.lastReviewed)}.
      </p>
      <p className="mt-4 max-w-prose text-[0.95rem] leading-relaxed">{guide.intro}</p>
      {current && n && (
        <button
          type="button"
          onClick={() => goTo(current)}
          className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-2"
        >
          <ArrowDown className="size-4" aria-hidden="true" />
          {started ? `Go to your next step (step ${n})` : "Skip to the steps"}
        </button>
      )}
    </header>
  );
}
