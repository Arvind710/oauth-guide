import { z } from "zod";
import type { LabStep } from "@/lib/schema/guide-v2";

/**
 * "How long did this take you?" per step: developers say whether a step took
 * less, about or more than the guide's estimate, and may give the number. Only
 * counts and sums are stored per guide and step (no text, no IP), so the guide
 * can show how its estimates hold up and the maintainer can re-estimate.
 */

export const TOOK = ["less", "about", "more"] as const;
export type Took = (typeof TOOK)[number];

/** A step with a wait is reported in days of waiting; any other step in minutes of work. */
export const unitOf = (step: Pick<LabStep, "time">): "days" | "min" => (step.time.waitDays?.[1] ? "days" : "min");

export const TimingReport = z.object({
  stepId: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(80),
  took: z.enum(TOOK),
  /** Minutes of work, or days of waiting for a step with a wait. */
  amount: z.number().int().min(0).max(100_000).optional(),
});
export type TimingReport = z.infer<typeof TimingReport>;

export interface StepTiming {
  less: number;
  about: number;
  more: number;
  /** Reports that gave a number, and their average. */
  withAmount: number;
  average: number | null;
}

/** Shown only from this many reports: fewer can't say much. */
export const MIN_REPORTS = 3;

/** Hash fields for one report: one count for the verdict, and the number if given. */
export function timingFields(r: TimingReport): [string, number][] {
  const out: [string, number][] = [[`${r.stepId}:${r.took}`, 1]];
  if (r.amount !== undefined) out.push([`${r.stepId}:n`, 1], [`${r.stepId}:sum`, r.amount]);
  return out;
}

/** The stored hash, read back per step. */
export function readTiming(hash: Record<string, number>): Record<string, StepTiming> {
  const out: Record<string, StepTiming> = {};
  for (const [field, raw] of Object.entries(hash)) {
    const i = field.lastIndexOf(":");
    const id = field.slice(0, i);
    const k = field.slice(i + 1);
    const v = Number(raw) || 0;
    const t = (out[id] ??= { less: 0, about: 0, more: 0, withAmount: 0, average: null });
    if (k === "less" || k === "about" || k === "more") t[k] += v;
    else if (k === "n") t.withAmount += v;
    else if (k === "sum") t.average = v; // divided below
  }
  for (const t of Object.values(out))
    t.average = t.withAmount > 0 && t.average !== null ? Math.round(t.average / t.withAmount) : null;
  return out;
}

export const reports = (t: StepTiming | undefined) => (t ? t.less + t.about + t.more : 0);

/** "5 developers: 1 less, 3 about right, 1 more; 12 min on average." */
export function describeTiming(t: StepTiming, unit: "days" | "min"): string {
  const n = reports(t);
  const parts = [t.less && `${t.less} less`, t.about && `${t.about} about right`, t.more && `${t.more} more`].filter(
    Boolean,
  );
  const avg = t.average !== null ? `; ${t.average} ${unit === "days" ? "days" : "min"} on average` : "";
  return `${n} developers who did this step: ${parts.join(", ")}${avg}.`;
}
