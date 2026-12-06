import type { LabGuide } from "@/lib/schema/guide-v2";

/** Working minutes per day, to put hands-on time and waiting on one calendar axis. */
export const WORKDAY_MIN = 6 * 60;

export interface PhaseRow {
  id: string;
  n: number;
  title: string;
  kind: LabGuide["phases"][number]["kind"];
  /** Hands-on minutes and waiting days, lower and upper. */
  active: [number, number];
  wait: [number, number];
  /** Calendar position in days, from the upper estimates. */
  start: number;
  work: number;
  waiting: number;
  /** Phase numbers a "start now" phase runs alongside. */
  alongside?: [number, number];
  stepIds: string[];
}

export interface Schedule {
  rows: PhaseRow[];
  /** Days from the start to the end of the last phase before upkeep. */
  end: number;
  /** The axis length in days (with room for the upkeep stub). */
  axis: number;
  unit: "minute" | "hour" | "day" | "week";
  /** Tick positions in days, with labels. */
  ticks: { at: number; label: string }[];
}

type Phase = Pick<LabGuide["phases"][number], "id" | "title" | "kind"> & {
  steps: {
    id: string;
    time: { activeMin: readonly [number, number]; waitDays?: readonly [number, number] | undefined };
  }[];
};

const sum = (xs: (readonly [number, number])[]): [number, number] =>
  xs.reduce<[number, number]>((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]);

const NICE = [1, 2, 3, 5, 10, 15, 20, 25, 50, 100];

/**
 * Lays the chosen path's phases on one calendar, from the upper estimates.
 * Core and launch phases run one after another; a "start now" (parallel) phase
 * starts at day 0 and overlaps them; upkeep (ongoing) follows the last one as
 * a short open-ended stub. Work is counted at 6 working hours a day.
 */
export function schedule(phases: Phase[]): Schedule {
  let cursor = 0;
  const rows: PhaseRow[] = phases.map((p, i) => {
    const active = sum(p.steps.map((s) => s.time.activeMin));
    const wait = sum(p.steps.map((s) => s.time.waitDays ?? [0, 0]));
    const work = active[1] / WORKDAY_MIN;
    const waiting = wait[1];
    let start = cursor;
    if (p.kind === "parallel") start = 0;
    else if (p.kind !== "ongoing") cursor += work + waiting;
    return {
      id: p.id,
      n: i + 1,
      title: p.title,
      kind: p.kind,
      active,
      wait,
      start,
      work,
      waiting,
      stepIds: p.steps.map((s) => s.id),
    };
  });
  // Upkeep starts once everything before it is done.
  const end = Math.max(cursor, ...rows.filter((r) => r.kind !== "ongoing").map((r) => r.start + r.work + r.waiting), 0);
  for (const r of rows) if (r.kind === "ongoing") r.start = end;
  const main = rows.filter((r) => r.kind === "core" || r.kind === "launch").map((r) => r.n);
  if (main.length) for (const r of rows) if (r.kind === "parallel") r.alongside = [main[0], main.at(-1)!];

  const hasUpkeep = rows.some((r) => r.kind === "ongoing");
  const span = end || 1 / 6;
  const axis = span * (hasUpkeep ? 1.15 : 1);
  const unit: Schedule["unit"] = span * WORKDAY_MIN < 90 ? "minute" : span < 1 ? "hour" : span <= 21 ? "day" : "week";
  // Days per unit, with 6 working hours a day.
  const per = { minute: 1 / WORKDAY_MIN, hour: 1 / 6, day: 1, week: 7 }[unit];
  const units = span / per;
  const step = NICE.find((s) => units / s <= 6) ?? Math.ceil(units / 6);
  const ticks: Schedule["ticks"] = [];
  for (let u = 0; u * per <= span + 1e-9; u += step) {
    const label = u === 0 ? "Start" : { minute: `${u} min`, hour: `${u} h`, day: `Day ${u}`, week: `Week ${u}` }[unit];
    ticks.push({ at: u * per, label });
  }
  return { rows, end, axis, unit, ticks };
}
