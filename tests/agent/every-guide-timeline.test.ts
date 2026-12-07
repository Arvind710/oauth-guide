import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toTimelineProblems } from "@/lib/agent/to-timeline";
import { timelineOf } from "@/lib/guides";
import { Guide } from "@/lib/schema/guide";

/**
 * Every generated guide is shown in the timeline format, edge cases included (EC-B03: an app
 * without OAuth used to fall back to the earlier format). All recorded guides must convert.
 */
const files: string[] = [];
const walk = (d: string) =>
  readdirSync(d).forEach((f) => {
    const p = path.join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".json")) files.push(p);
  });
walk("docs/eval-results/guides");
walk("data/samples");

describe("every generated guide converts to the timeline format", () => {
  it("has guides to check", () => expect(files.length).toBeGreaterThan(30));
  it.each(files)("%s", (f) => {
    const g = Guide.parse(JSON.parse(readFileSync(f, "utf8")));
    expect(timelineOf(g), toTimelineProblems(g).join("; ")).toBeTruthy();
  });
});
