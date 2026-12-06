import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { invalidReason, keyFigures, stepsFor, summarize, withRating, type Answers } from "@/lib/lab/path";
import { codeArtifacts, defaultInputs, fill, fillValues, textArtifact } from "@/lib/lab/templates";
import { labGuideProblems } from "@/lib/schema/guide-v2";

/** Every combination of answers: each single-choice option, and for multi-choice each option alone. */
function combinations(g: NonNullable<ReturnType<typeof loadLabGuide>>): Answers[] {
  let out: Answers[] = [{}];
  for (const q of g.questions) {
    out = out.flatMap((a) => q.options.map((o) => ({ ...a, [q.id]: [o.value] })));
  }
  return out.map((a) => withRating(g, a));
}

describe.each(labSlugs())("timeline guide %s", (slug) => {
  const g = loadLabGuide(slug)!;
  const steps = g.phases.flatMap((p) => p.steps);
  const claimIds = new Set(steps.flatMap((s) => s.claims.map((c) => c.id)));

  it("passes the cross-checks and has no Composio content", () => {
    expect(labGuideProblems(g)).toEqual([]);
    expect(readFileSync(`data/lab/${slug}.json`, "utf8")).not.toMatch(/composio/i);
  });

  it("has unique IDs and links every pitfall and option to a claim in the guide", () => {
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    const all = steps.flatMap((s) => s.claims.map((c) => c.id));
    expect(new Set(all).size).toBe(all.length);
    for (const s of steps)
      for (const p of s.pitfalls) for (const id of p.claimIds) expect(claimIds, `${s.id} → ${id}`).toContain(id);
    for (const q of g.questions) for (const o of q.options) if (o.claimId) expect(claimIds).toContain(o.claimId);
    const ids = new Set(steps.map((s) => s.id));
    for (const p of g.prerequisites) if (p.stepId) expect(ids, p.id).toContain(p.stepId);
  });

  it("serves every media file from the evidence folder", () => {
    for (const m of steps.flatMap((s) => s.media))
      expect(existsSync(path.join("docs/evidence/screenshots", m.file)), m.file).toBe(true);
  });

  it("gives every possible path steps, consistent totals and three figures", () => {
    for (const a of combinations(g)) {
      if (invalidReason(g, a)) continue;
      const on = stepsFor(g, a).flatMap((p) => p.steps);
      expect(on.length, JSON.stringify(a)).toBeGreaterThan(0);
      expect(summarize(g, a).steps).toBe(on.length);
      expect(keyFigures(g, a)).toHaveLength(3);
    }
  });

  it("fills every placeholder in steps, code and drafts", () => {
    for (const a of combinations(g)) {
      if (invalidReason(g, a)) continue;
      const f = fillValues(g, defaultInputs(g), a);
      expect(fill(JSON.stringify(steps), f).match(/\{\{\w+(:\d+)?\}\}/g), JSON.stringify(a)).toBeNull();
      for (const c of codeArtifacts(g, f)) expect(c.body, c.title).not.toMatch(/\{\{\w+\}\}/);
      for (const d of g.drafts) expect(textArtifact(d.key, g, f, a)!.body, d.key).not.toMatch(/\{\{\w+(:\d+)?\}\}/);
    }
  });

  it("gives every agent task the stop rule", () => {
    for (const s of steps.filter((x) => x.agentTask))
      expect(s.agentTask, s.id).toMatch(/Stop and ask me before you accept any terms/);
  });
});
