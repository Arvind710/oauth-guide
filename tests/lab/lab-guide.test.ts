import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadLabGuide } from "@/lib/lab/load";
import {
  applies,
  cleanAnswers,
  defaultAnswers,
  invalidReason,
  keyFigures,
  stepsFor,
  summarize,
  withRating,
  type Answers,
} from "@/lib/lab/path";
import { codeArtifacts, defaultInputs, fill, fillValues, textArtifact } from "@/lib/lab/templates";
import { labGuideProblems } from "@/lib/schema/guide-v2";

const g = loadLabGuide("gmail")!;
const steps = g.phases.flatMap((p) => p.steps);
const claimIds = new Set(steps.flatMap((s) => s.claims.map((c) => c.id)));
const R = "https://www.googleapis.com/auth/";
/** Gmail answers: account, audience and the scopes (short names). */
const at = (account: string, audience: string, scopes: string[]): Answers =>
  withRating(g, { account: [account], audience: [audience], scopes: scopes.map((x) => R + x) });
const scopeSets = [[], ["gmail.labels"], ["gmail.send"], ["gmail.readonly"], ["gmail.send", "gmail.readonly"]];
const choices: Answers[] = ["personal", "workspace"].flatMap((a) =>
  ["testing", "internal", "public"].flatMap((au) => scopeSets.map((sc) => at(a, au, sc))),
);

describe("Gmail timeline guide (data)", () => {
  it("parses and has no Composio content (retired from this format)", () => {
    expect(g.slug).toBe("gmail");
    expect(readFileSync("data/lab/gmail.json", "utf8")).not.toMatch(/composio/i);
  });

  it("has unique step and claim IDs", () => {
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    const all = steps.flatMap((s) => s.claims.map((c) => c.id));
    expect(new Set(all).size).toBe(all.length);
  });

  it("links every pitfall, scope and prerequisite to something that exists", () => {
    for (const s of steps)
      for (const p of s.pitfalls) for (const id of p.claimIds) expect(claimIds, `${s.id} → ${id}`).toContain(id);
    for (const q of g.questions) for (const o of q.options) if (o.claimId) expect(claimIds).toContain(o.claimId);
    expect(labGuideProblems(g)).toEqual([]);
    const ids = new Set(steps.map((s) => s.id));
    for (const p of g.prerequisites) if (p.stepId) expect(ids, p.id).toContain(p.stepId);
  });

  it("serves every media file from the evidence folder", () => {
    for (const m of steps.flatMap((s) => s.media))
      expect(existsSync(path.join("docs/evidence/screenshots", m.file)), m.file).toBe(true);
  });

  it("gives every console step an agent task with the stop rule", () => {
    for (const s of steps.filter(
      (x) => x.owner === "your-agent" && x.actions.some((a) => a.url?.includes("console.cloud.google.com")),
    ))
      expect(s.agentTask, s.id).toMatch(/Stop and ask me before you accept any terms/);
  });

  it("leaves no unfilled placeholder in any step text", () => {
    const text = JSON.stringify(steps);
    const filled = fill(text, fillValues(g, defaultInputs(g), defaultAnswers(g)));
    expect(filled.match(/\{\{\w+\}\}/g)).toBeNull();
  });
});

describe("path computation", () => {
  it("derives the rating from the strictest chosen scope", () => {
    expect(at("personal", "public", []).rating).toEqual(["non-sensitive"]);
    expect(at("personal", "public", ["gmail.send"]).rating).toEqual(["sensitive"]);
    expect(at("personal", "public", ["gmail.send", "gmail.readonly"]).rating).toEqual(["restricted"]);
  });

  it("rejects Internal for a personal account (GC7)", () => {
    expect(invalidReason(g, at("personal", "internal", ["gmail.send"]))).toMatch(/Workspace/);
    expect(invalidReason(g, at("workspace", "internal", ["gmail.send"]))).toBeUndefined();
  });

  it("cleans stored or posted answers against the guide's questions", () => {
    const a = cleanAnswers(g, { audience: ["nope"], scopes: [R + "gmail.send", "x"], extra: ["y"] });
    expect(a.audience).toEqual(defaultAnswers(g).audience);
    expect(a.scopes).toEqual([R + "gmail.send"]);
    expect(a.rating).toEqual(["sensitive"]);
    expect(a).not.toHaveProperty("extra");
    expect(cleanAnswers(g, null)).toEqual(defaultAnswers(g));
  });

  it("totals match the sum of the steps on every path", () => {
    for (const c of choices) {
      const on = stepsFor(g, c).flatMap((p) => p.steps);
      const sum = summarize(g, c);
      expect(sum.steps).toBe(on.length);
      expect(sum.activeMin[1]).toBe(on.reduce((n, s) => n + s.time.activeMin[1], 0));
      expect(sum.launch.activeMin[1] + sum.ongoing.activeMin[1]).toBe(sum.activeMin[1]);
      expect(Object.values(sum.byOwner).reduce((a, b) => a + b, 0)).toBe(on.length);
    }
  });

  it("shapes the path as the evidence says", () => {
    const ids = (c: Answers) => stepsFor(g, c).flatMap((p) => p.steps.map((s) => s.id));
    // Testers only: no launch, no review.
    expect(ids(at("personal", "testing", ["gmail.readonly"]))).not.toContain("submit");
    // Internal: no review even for restricted scopes.
    const internal = ids(at("workspace", "internal", ["gmail.readonly"]));
    expect(internal).toContain("internal");
    expect(internal).not.toContain("submit");
    expect(internal).not.toContain("test-users");
    // Public, sensitive: verification but no security assessment.
    const sensitive = ids(at("personal", "public", ["gmail.send"]));
    expect(sensitive).toContain("submit");
    expect(sensitive).not.toContain("casa");
    // Public, restricted: assessment and yearly re-verification.
    const restricted = ids(at("personal", "public", ["gmail.readonly"]));
    expect(restricted).toEqual(expect.arrayContaining(["submit", "casa", "assessor", "reverify"]));
    // Public, non-sensitive: publish without verification.
    const plain = ids(at("personal", "public", ["gmail.labels"]));
    expect(plain).toContain("publish");
    expect(plain).not.toContain("submit");
    expect(summarize(g, at("personal", "testing", ["gmail.readonly"])).launch.waitDays[1]).toBe(0);
  });

  it("applies a filter only on the listed dimensions", () => {
    expect(applies(undefined, choices[0])).toBe(true);
    expect(applies({ rating: ["restricted"] }, at("personal", "public", ["gmail.send"]))).toBe(false);
    expect(applies({ audience: ["public", "testing"] }, at("personal", "public", []))).toBe(true);
  });
});

describe("generated artifacts", () => {
  const answers = defaultAnswers(g);
  const filled = fillValues(g, { ...defaultInputs(g), appName: "Inbox Pilot" }, answers);

  it("builds the authorization request the provider expects", () => {
    const [ts, py, curl] = codeArtifacts(g, filled).map((a) => a.body);
    for (const code of [ts, py]) {
      expect(code).toContain(g.oauth!.authorize);
      expect(code).toContain(g.oauth!.token);
      expect(code).toContain('"http://localhost:8787/oauth/callback"');
      expect(code).toContain("access_type");
      expect(code).toContain("code_challenge_method");
      expect(code).toContain("gmail.readonly");
      expect(code).toContain(g.oauth!.firstCall!.url);
      expect(code).not.toMatch(/GOCSPX|client_secret\s*[:=]\s*["'][^"']+["']/); // never a literal secret
    }
    expect(ts).toContain("server.listen(8787");
    expect(py).toContain('HTTPServer(("localhost", 8787)');
    expect(curl).toContain("grant_type=refresh_token");
  });

  it("fills every draft from the inputs", () => {
    for (const d of g.drafts) {
      const a = textArtifact(d.key, g, filled, answers)!;
      expect(a.body.length, d.key).toBeGreaterThan(40);
      expect(a.body, d.key).not.toMatch(/\{\{\w+(:\d+)?\}\}/);
    }
    expect(textArtifact("config", g, filled, answers)!.body).toContain(
      "Authorized redirect URIs: http://localhost:8787/oauth/callback",
    );
    expect(textArtifact("justification", g, filled, answers)!.body).toContain("gmail.readonly (restricted)");
    expect(textArtifact("nope", g, filled, answers)).toBeUndefined();
  });
});

/**
 * Gmail before and after the move to guide-defined questions (lab-1 → lab-2):
 * the golden file was written by the lab-1 code for every answer combination
 * and two sets of details. Steps, totals, figures, code and drafts must match.
 */
describe("Gmail is unchanged by the lab-2 format (golden file)", () => {
  const golden = JSON.parse(readFileSync("tests/lab/golden/gmail.json", "utf8")) as {
    paths: {
      account: string;
      audience: string;
      scopes: string[];
      steps: string[];
      summary: unknown;
      figures: unknown;
    }[];
    artifacts: { inputs: Record<string, unknown> & { scopes: string[] }; code: unknown[]; text: { key: string }[] }[];
  };
  const answersOf = (account: string, audience: string, scopes: string[]) =>
    withRating(g, { account: [account], audience: [audience], scopes });

  it("keeps the steps, totals and figures for all 42 answer combinations", () => {
    expect(golden.paths).toHaveLength(42);
    for (const p of golden.paths) {
      const a = answersOf(p.account, p.audience, p.scopes);
      const label = `${p.account}/${p.audience}/${p.scopes.length}`;
      expect(
        stepsFor(g, a).flatMap((ph) => ph.steps.map((s) => s.id)),
        label,
      ).toEqual(p.steps);
      expect(summarize(g, a), label).toEqual(p.summary);
      // The golden file predates the "estimate" mark; the figures themselves must not change.
      expect(
        keyFigures(g, a).map((f) => {
          const copy = { ...f };
          delete copy.estimate;
          return copy;
        }),
        label,
      ).toEqual(p.figures);
    }
  });

  it("marks a figure as an estimate only when most of its time is estimated", () => {
    const steps = g.phases.flatMap((p) => p.steps);
    const allEstimated = {
      ...g,
      phases: g.phases.map((p) => ({
        ...p,
        steps: p.steps.map((s) => ({ ...s, time: { ...s.time, basis: "Estimate, not measured: x" } })),
      })),
    };
    const none = {
      ...g,
      phases: g.phases.map((p) => ({
        ...p,
        steps: p.steps.map((s) => ({ ...s, time: { ...s.time, basis: "Measured in the hands-on run" } })),
      })),
    };
    expect(steps.length).toBeGreaterThan(0);
    const a = answersOf("personal", "public", ["https://www.googleapis.com/auth/gmail.send"]);
    expect(
      keyFigures(allEstimated, a)
        .slice(0, 2)
        .every((f) => f.estimate),
    ).toBe(true);
    expect(keyFigures(none, a).some((f) => f.estimate)).toBe(false);
  });

  it("generates byte-identical code and drafts", () => {
    for (const v of golden.artifacts) {
      const { scopes, ...rest } = v.inputs;
      const answers = answersOf("personal", "public", scopes);
      const filled = fillValues(g, rest as Record<string, string>, answers);
      expect(codeArtifacts(g, filled)).toEqual(v.code);
      for (const t of v.text) expect(textArtifact(t.key, g, filled, answers), t.key).toEqual(t);
    }
  });
});
