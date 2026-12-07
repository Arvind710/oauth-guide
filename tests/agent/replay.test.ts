import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { seenUrls } from "@/lib/agent/anthropic";
import { runPipeline } from "@/lib/agent/pipeline";
import { snapshotUrls } from "@/lib/composio/snapshot";
import { checkInvariants, normaliseUrl } from "@/lib/rules/invariants";
import type { RunEvent } from "@/lib/schema/events";
import { Guide } from "@/lib/schema/guide";
import { LabGuide, labGuideProblems } from "@/lib/schema/guide-v2";
import { MemoryStore } from "@/lib/store/memory";
import { keys } from "@/lib/store/keys";
import { errorIndexEntries } from "@/lib/agent/derive";
import { replayer, type Recording } from "../../scripts/lib-recording";

/**
 * Replays real recorded runs (scripts/record-fixtures.ts) through the
 * current pipeline code, with no network: every model response and probe
 * comes from the fixture.
 */
const DIR = path.join(__dirname, "..", "fixtures", "runs");
const fixtures = readdirSync(DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({
    name: f.replace(/\.json$/, ""),
    ...(JSON.parse(readFileSync(path.join(DIR, f), "utf8")) as Recording & { query: string }),
  }));

describe.each(fixtures)("replay: $name", (fx) => {
  async function replay() {
    const { model, probe } = replayer(fx);
    const events: RunEvent[] = [];
    const outcome = await runPipeline(
      { runId: "01JREPLAY00000000000000000", query: fx.query, inputs: {}, regenerate: true },
      { model, probeGet: probe, store: new MemoryStore(), onEvent: (e) => events.push(e) },
    );
    return { outcome, events };
  }

  it("indexes the guide and its error strings when it persists (A23)", async () => {
    const { model, probe } = replayer(fx);
    const s = new MemoryStore();
    const outcome = await runPipeline(
      { runId: "01JREPLAY00000000000000000", query: fx.query, inputs: {}, regenerate: true },
      { model, probeGet: probe, store: s },
    );
    expect(await s.smembers(keys.guideIndex)).toContain(outcome.guide!.slug);
    const expected = errorIndexEntries(outcome.guide!).map((e) => JSON.stringify({ error: e.error, ...e.ref }));
    expect((await s.smembers(keys.errorCorpus)).sort()).toEqual([...new Set(expected)].sort());
  });

  it("produces a valid guide with events in order", async () => {
    const { outcome, events } = await replay();
    expect(Guide.safeParse(outcome.guide).success).toBe(true);
    expect(events[0].type).toBe("run.started");
    expect(events.at(-1)?.type).toBe("run.done");
    const types = events.map((e) => e.type);
    if (outcome.guide!.pattern !== "NOT_OAUTH2") {
      expect(types.filter((t) => t === "section.ready")).toHaveLength(3);
      expect(types.lastIndexOf("section.ready")).toBeLessThan(types.indexOf("claim.checked"));
    }
  });

  it("writes a valid timeline guide from the compose pass (A37)", async () => {
    const { outcome, events } = await replay();
    const g = outcome.guide!;
    const t = LabGuide.parse(g.timeline);
    expect(labGuideProblems(t)).toEqual([]);
    expect(JSON.stringify(t)).not.toMatch(/composio/i);
    // Every guide is in the timeline format, apps without OAuth included (EC-B03).
    if (g.pattern === "NOT_OAUTH2") return expect(t.noOAuthApp).toBe(true);
    // Compose wrote the instructions: at least one action names a place in the console, as a path or a quoted label.
    expect(
      t.phases.flatMap((p) => p.steps).some((s) => s.actions.some((a) => a.where || /["“][^"”]{3,}["”]/.test(a.do))),
    ).toBe(true);
    console.log(
      `${fx.name}: ${t.phases.flatMap((p) => p.steps).length} steps; code ${t.oauth ? (t.oauth.firstCall ? "with first call" : "without first call") : "left out"}`,
    );
    expect(events.some((e) => e.type === "progress" && e.stage === "compose")).toBe(true);
  });

  it("cites only URLs seen in the run's tool results or probes (INV-4)", async () => {
    const { outcome } = await replay();
    const allowed = new Set(
      [
        ...Object.values(fx.calls).flatMap((r) => seenUrls(r.responses).map((s) => s.url)),
        ...Object.keys(fx.probes),
        ...snapshotUrls,
      ].map(normaliseUrl),
    );
    // Other rule notes (e.g. a quantity in a title) are reported on the guide, not fatal; this test is about URLs.
    expect(checkInvariants(outcome.guide!, { allowedUrls: allowed }).filter((v) => v.invariant === "INV-4")).toEqual(
      [],
    );
  });
});

it("the non-OAuth-2 fixture yields a NOT_OAUTH2 short guide", async () => {
  const fx = fixtures.find((f) => f.name.includes("not-oauth2"))!;
  const { model, probe } = replayer(fx);
  const { guide } = await runPipeline(
    { runId: "01JREPLAY00000000000000001", query: fx.query, inputs: {}, regenerate: true },
    { model, probeGet: probe, store: new MemoryStore() },
  );
  expect(guide?.pattern).toBe("NOT_OAUTH2");
});
