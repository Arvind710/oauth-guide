import { z } from "zod";
import { Inputs } from "./guide";

/** Server-sent events of a live run (architecture §7). */
export const RunEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("run.started"),
    runId: z.string(),
    query: z.string(),
    inputs: Inputs,
    /** When it happened (ISO), so a reloaded page can show stage times. */
    at: z.string().optional(),
  }),
  z.object({
    type: z.literal("activity"),
    stage: z.string(),
    message: z.string(),
    detail: z.string().optional(),
    /** On the identify activity: the app found, so the run view can show its logo (A44). */
    app: z.object({ product: z.string(), domain: z.string().optional() }).optional(),
    at: z.string().optional(),
  }),
  /** One small piece of work as it happens (a search, a page read), for the run view's live feed. */
  z.object({
    type: z.literal("step"),
    stage: z.string(),
    kind: z.enum(["search", "read", "check", "note"]),
    text: z.string(),
    url: z.string().optional(),
    at: z.string().optional(),
  }),
  /** Counts for the run view (pages read, claims to check, steps written); no model text. */
  z.object({ type: z.literal("progress"), stage: z.string(), counts: z.record(z.string(), z.number()) }),
  z.object({ type: z.literal("section.ready"), section: z.string(), data: z.unknown() }),
  z.object({
    type: z.literal("claim.checked"),
    claimId: z.string(),
    status: z.enum(["confirmed", "downgraded", "corrected", "unknown"]),
    note: z.string().optional(),
  }),
  z.object({
    type: z.literal("run.done"),
    slug: z.string(),
    version: z.string(),
    partial: z.boolean(),
    /** When the guide was saved: the run's end. Runs before 2026-12-09 have none. */
    at: z.string().optional(),
  }),
  z.object({
    type: z.literal("run.error"),
    stage: z.string(),
    code: z.string(),
    message: z.string(),
    recoverable: z.boolean(),
    /** Other products the query could mean ("Did you mean"), each with the query to run. */
    suggestions: z.array(z.object({ label: z.string(), query: z.string() })).optional(),
  }),
]);

export type RunEvent = z.infer<typeof RunEvent>;
