"use client";

import { Timer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { fmtDays, fmtMinutes } from "@/lib/lab/path";
import { describeTiming, MIN_REPORTS, reports, type Took, unitOf } from "@/lib/lab/timing";
import type { LabStep } from "@/lib/schema/guide-v2";
import { useLab } from "./lab-context";

const CHOICES: { took: Took; label: string }[] = [
  { took: "less", label: "Less" },
  { took: "about", label: "About that" },
  { took: "more", label: "More" },
];

/**
 * "How long did this take you?" under a done step, and what other developers
 * reported once there are enough reports. One tap is enough; the number is optional.
 */
export function StepTiming({ step, done, open }: { step: LabStep; done: boolean; open: boolean }) {
  const { timing, timed, reportTiming } = useLab();
  const [picked, setPicked] = useState<Took | null>(null);
  const [amount, setAmount] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "failed">("idle");
  /** The thanks shows once, right after sending; later visits stay quiet. */
  const [sent, setSent] = useState(false);
  const unit = unitOf(step);
  const ours = unit === "days" ? `waiting ${fmtDays(step.time.waitDays!)}` : fmtMinutes(step.time.activeMin);
  const t = timing[step.id];
  const reported = timed.includes(step.id);

  const send = async (took: Took, n?: number) => {
    setState("sending");
    const ok = await reportTiming(step.id, took, n);
    setState(ok ? "idle" : "failed");
    setSent(ok);
  };

  return (
    <div className="mt-2 max-w-prose space-y-2 text-xs text-muted-foreground empty:hidden">
      {open && reports(t) >= MIN_REPORTS && (
        <p className="flex items-start gap-1.5">
          <Timer className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-medium text-foreground">Reported by developers</span>: {describeTiming(t!, unit)} Our
            figure: {ours}.
          </span>
        </p>
      )}
      {done && !reported && (
        <form
          className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2"
          aria-label="How long did this step take you?"
          onSubmit={(e) => {
            e.preventDefault();
            if (picked) void send(picked, amount === "" ? undefined : Number(amount));
          }}
        >
          <span className="w-full">
            How long did this take you? We said {ours}. Your answer helps us correct the estimate; only the count is
            kept.
          </span>
          {CHOICES.map((c) => (
            <Button
              key={c.took}
              type="button"
              size="sm"
              variant={picked === c.took ? "default" : "outline"}
              aria-pressed={picked === c.took}
              onClick={() => setPicked(c.took)}
            >
              {c.label}
            </Button>
          ))}
          {picked && (
            <>
              <label className="flex items-center gap-1">
                <span>{unit === "days" ? "Days waited" : "Minutes"} (optional)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100000}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
                  className="w-20 rounded border bg-background px-1.5 py-0.5 text-foreground"
                />
              </label>
              <Button type="submit" size="sm" disabled={state === "sending"}>
                Send
              </Button>
            </>
          )}
          {state === "failed" && <span className="w-full text-rose-600">Couldn&apos;t send; try again later.</span>}
        </form>
      )}
      {done && reported && state === "idle" && sent && <p>Thanks: your time for this step is counted.</p>}
    </div>
  );
}
