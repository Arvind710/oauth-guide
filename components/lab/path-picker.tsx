"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { invalidReason, type Answers } from "@/lib/lab/path";
import type { LabGuide, Question } from "@/lib/schema/guide-v2";

const TONE = {
  low: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  medium: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  high: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
} as const;

const COUNT = ["no", "one", "two", "three", "four", "five", "six"];

/** "Three questions": the guide's question count in words, for the contents list. */
export function questionsTitle(n: number): string {
  const w = COUNT[n] ?? String(n);
  return `${w[0].toUpperCase()}${w.slice(1)} question${n === 1 ? "" : "s"}`;
}

/**
 * The guide's questions, as controls that drive the whole page. Open on a
 * first visit; once answered, folded to one line of answers with "Change",
 * so the steps move up.
 */
export function PathPicker({
  guide,
  choice,
  onChoice,
  answered,
}: {
  guide: LabGuide;
  choice: Answers;
  onChoice: (a: Answers) => void;
  answered: boolean;
}) {
  const [editing, setEditing] = useState<boolean | null>(null);
  const invalid = invalidReason(guide, choice);
  const open = editing ?? (!answered || !!invalid);
  const rating = guide.rating;
  const level = rating?.levels.find((l) => l.value === choice.rating?.[0]);
  const toneOf = (value?: string) => TONE[rating?.levels.find((l) => l.value === value)?.tone ?? "low"];
  const n = guide.questions.length;
  if (!open)
    return (
      <section aria-labelledby="path-h" className="rounded-lg border bg-muted/30 px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-sm">
            <span id="path-h" className="font-semibold">
              Your answers:
            </span>{" "}
            {guide.questions
              .map((q) => {
                const picked = q.options.filter((o) => choice[q.id]?.includes(o.value));
                return q.kind === "multi" && picked.length > 2
                  ? `${picked.length} ${q.id === guide.scopeQuestion || q.id === rating?.question ? "scopes" : "choices"}`
                  : picked.map((o) => o.label).join(", ") || "none";
              })
              .join(" · ")}
            {rating && level && (
              <span className={cn("ml-2 rounded px-1.5 text-xs font-medium", TONE[level.tone])}>{level.value}</span>
            )}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)} aria-expanded={false}>
            <Pencil aria-hidden="true" /> Change
          </Button>
        </div>
      </section>
    );
  return (
    <section aria-labelledby="path-h" className="rounded-lg border bg-muted/30 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="path-h" className="text-lg font-semibold">
          Start here: {COUNT[n] ?? n} question{n === 1 ? "" : "s"} about your app
        </h2>
        {!invalid && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onChoice(choice); // stores the answers, kept as they are
              setEditing(false);
            }}
          >
            {answered ? "Done" : "Use these answers"}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Your answers decide which steps you need. The map, the times and the step list below all change to match.
      </p>
      <div className={cn("mt-3 grid gap-4", n >= 3 ? "md:grid-cols-3" : n === 2 ? "md:grid-cols-2" : "")}>
        {guide.questions.map((q) => (
          <QuestionControl
            key={q.id}
            q={q}
            value={choice[q.id] ?? []}
            onChange={(v) => {
              // The first answer marks the questions answered; stay open until "Use these answers".
              if (editing === null) setEditing(true);
              onChoice({ ...choice, [q.id]: v });
            }}
            badge={
              q.id === rating?.question ? (o) => ({ text: o.rating ?? "", className: toneOf(o.rating) }) : undefined
            }
          />
        ))}
      </div>
      <p className="mt-3 text-sm" aria-live="polite">
        {invalid ? (
          <span className="font-medium text-rose-700 dark:text-rose-300">{invalid}</span>
        ) : rating && level ? (
          <>
            {rating.label} <span className={cn("rounded px-1.5 font-medium", TONE[level.tone])}>{level.value}</span>.{" "}
            {level.means}
            {rating.outside &&
              level.value !== rating.levels[0].value &&
              !Object.entries(rating.outside.when).every(([k, vs]) => (choice[k] ?? []).some((v) => vs.includes(v))) &&
              ` ${rating.outside.text}`}
          </>
        ) : null}
      </p>
    </section>
  );
}

function QuestionControl({
  q,
  value,
  onChange,
  badge,
}: {
  q: Question;
  value: string[];
  onChange: (v: string[]) => void;
  badge?: (o: Question["options"][number]) => { text: string; className: string };
}) {
  const multi = q.kind === "multi";
  const toggle = (v: string) =>
    onChange(
      multi
        ? value.includes(v)
          ? value.filter((x) => x !== v)
          : q.options.map((o) => o.value).filter((x) => x === v || value.includes(x))
        : [v],
    );
  return (
    <fieldset>
      <legend className="text-sm font-medium">{q.label}</legend>
      {q.hint && <p className="mt-0.5 text-xs text-muted-foreground">{q.hint}</p>}
      <div className="mt-1.5 space-y-1">
        {q.options.map((o) => {
          const b = badge?.(o);
          return (
            <label key={o.value} className="flex items-center gap-2 text-sm">
              <input
                type={multi ? "checkbox" : "radio"}
                name={q.id}
                checked={value.includes(o.value)}
                // A page streamed in after the shell can leave radios unticked while React thinks they're ticked; re-sync on every render.
                ref={(el) => {
                  if (el) el.checked = value.includes(o.value);
                }}
                onChange={() => toggle(o.value)}
                className="size-4 accent-foreground"
              />
              <span>{o.label}</span>
              {o.detail && <code className="text-xs text-muted-foreground">{o.detail}</code>}
              {b && <span className={cn("ml-auto rounded px-1.5 text-[11px] font-medium", b.className)}>{b.text}</span>}
            </label>
          );
        })}
      </div>
      {q.link && (
        <a
          href={q.link.url}
          target="_blank"
          rel="noreferrer"
          className="mt-1.5 inline-block text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          {q.link.label}
        </a>
      )}
    </fieldset>
  );
}
