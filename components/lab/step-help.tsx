"use client";

import { AlertTriangle, LifeBuoy, MessageSquare, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { matchPitfall, type PitfallHit } from "@/lib/lab/help";
import { fill } from "@/lib/lab/templates";
import { useLab } from "./lab-context";

/**
 * "Stuck?" for one step, free first: what the developer pastes or describes is
 * matched against the guide's known problems in the browser (no network call).
 * Only when nothing matches does "Ask the copilot" send it, with the step.
 */
export function StepHelp({ stepId }: { stepId: string }) {
  const { guide, choice, filled, number, goTo, ask, setHelpFor } = useLab();
  const [text, setText] = useState("");
  const [hits, setHits] = useState<PitfallHit[] | null>(null);
  const n = number.get(stepId);
  const check = () => setHits(text.trim() ? matchPitfall(text, guide, choice, stepId) : null);
  return (
    <div
      role="region"
      aria-label={`Help with step ${n}`}
      className="mt-3 max-w-prose rounded-md border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/30"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <LifeBuoy className="size-4" aria-hidden="true" /> What do you see instead?
        </p>
        <button
          type="button"
          onClick={() => setHelpFor(null)}
          className="rounded p-0.5 text-muted-foreground hover:text-foreground"
          aria-label="Close help"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Paste the error or describe the screen. It&apos;s checked against the problems this guide knows, in your
        browser.
      </p>
      <form
        className="mt-2 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          check();
        }}
      >
        <label htmlFor={`help-${stepId}`} className="sr-only">
          Error or what you see
        </label>
        <textarea
          id={`help-${stepId}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="e.g. Error 400: redirect_uri_mismatch"
          className="min-h-9 flex-1 resize-none rounded-md border bg-background px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
        />
        <Button type="submit" size="sm" disabled={!text.trim()}>
          Check
        </Button>
      </form>
      {hits && (
        <div aria-live="polite" className="mt-3 space-y-2 text-sm">
          {hits.length === 0 ? (
            <p className="text-muted-foreground">This guide doesn&apos;t list that problem.</p>
          ) : (
            <ul className="space-y-2">
              {hits.slice(0, 3).map((h) => (
                <li key={`${h.stepId}-${h.what}`} className="rounded-md border bg-background p-2">
                  <p className="flex gap-1.5">
                    {h.blocker && (
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-600" aria-label="blocker" />
                    )}
                    <span>
                      {fill(h.what, filled)}
                      {h.error && (
                        <>
                          {" "}
                          <code className="rounded bg-muted px-1 text-xs">{h.error}</code>
                        </>
                      )}
                    </span>
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    <strong className="text-foreground">Fix:</strong> {fill(h.fix, filled)}
                  </p>
                  {h.stepId !== stepId && (
                    <button
                      type="button"
                      onClick={() => goTo(h.stepId)}
                      className="mt-1 text-xs underline underline-offset-2"
                    >
                      Go to step {h.n}: {h.stepTitle}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              ask(
                `I'm on step ${n}. ${hits.length ? "That fix didn't solve it. " : ""}I see: ${text.trim()}`,
                stepId,
                true,
              )
            }
          >
            <MessageSquare aria-hidden="true" /> {hits.length ? "Still stuck? Ask the copilot" : "Ask the copilot"}
          </Button>
        </div>
      )}
    </div>
  );
}
