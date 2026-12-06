import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadLabGuide } from "@/lib/lab/load";
import { applies, stepsFor, summarize, tierOf, validChoice, type PathChoice } from "@/lib/lab/path";
import { codeArtifacts, DEFAULT_INPUTS, fill, textArtifact } from "@/lib/lab/templates";
import { ACCOUNT_TYPES, ARTIFACTS, AUDIENCES, TIERS } from "@/lib/schema/guide-v2";

const g = loadLabGuide("gmail")!;
const steps = g.phases.flatMap((p) => p.steps);
const claimIds = new Set(steps.flatMap((s) => s.claims.map((c) => c.id)));
const choices: PathChoice[] = ACCOUNT_TYPES.flatMap((account) =>
  AUDIENCES.flatMap((audience) => TIERS.map((tier) => ({ account, audience, tier }))),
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
    for (const s of g.scopes) expect(claimIds).toContain(s.claimId);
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
    const filled = fill(text, DEFAULT_INPUTS);
    expect(filled.match(/\{\{\w+\}\}/g)).toBeNull();
  });
});

describe("path computation", () => {
  it("derives the tier from the most sensitive scope", () => {
    expect(tierOf(g, [])).toBe("non-sensitive");
    expect(tierOf(g, ["https://www.googleapis.com/auth/gmail.send"])).toBe("sensitive");
    expect(
      tierOf(g, ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.readonly"]),
    ).toBe("restricted");
  });

  it("rejects Internal for a personal account (GC7)", () => {
    expect(validChoice({ account: "personal", audience: "internal", tier: "sensitive" }).ok).toBe(false);
    expect(validChoice({ account: "workspace", audience: "internal", tier: "sensitive" }).ok).toBe(true);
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
    const at = (c: PathChoice) => stepsFor(g, c).flatMap((p) => p.steps.map((s) => s.id));
    // Testers only: no launch, no review.
    expect(at({ account: "personal", audience: "testing", tier: "restricted" })).not.toContain("submit");
    // Internal: no review even for restricted scopes.
    const internal = at({ account: "workspace", audience: "internal", tier: "restricted" });
    expect(internal).toContain("internal");
    expect(internal).not.toContain("submit");
    expect(internal).not.toContain("test-users");
    // Public, sensitive: verification but no security assessment.
    const sensitive = at({ account: "personal", audience: "public", tier: "sensitive" });
    expect(sensitive).toContain("submit");
    expect(sensitive).not.toContain("casa");
    // Public, restricted: assessment and yearly re-verification.
    const restricted = at({ account: "personal", audience: "public", tier: "restricted" });
    expect(restricted).toEqual(expect.arrayContaining(["submit", "casa", "assessor", "reverify"]));
    // Public, non-sensitive: publish without verification.
    const plain = at({ account: "personal", audience: "public", tier: "non-sensitive" });
    expect(plain).toContain("publish");
    expect(plain).not.toContain("submit");
    expect(summarize(g, { account: "personal", audience: "testing", tier: "restricted" }).launch.waitDays[1]).toBe(0);
  });

  it("applies a filter only on the listed dimensions", () => {
    expect(applies(undefined, choices[0])).toBe(true);
    expect(applies({ tier: ["restricted"] }, { account: "personal", audience: "public", tier: "sensitive" })).toBe(
      false,
    );
  });
});

describe("generated artifacts", () => {
  const inputs = { ...DEFAULT_INPUTS, appName: "Inbox Pilot", redirectUri: "http://localhost:8787/oauth/callback" };

  it("builds the authorization request the provider expects", () => {
    const [ts, py, curl] = codeArtifacts(g, inputs).map((a) => a.body);
    for (const code of [ts, py]) {
      expect(code).toContain(g.endpoints.authorize);
      expect(code).toContain(g.endpoints.token);
      expect(code).toContain('"http://localhost:8787/oauth/callback"');
      expect(code).toContain("access_type");
      expect(code).toContain("code_challenge_method");
      expect(code).toContain("gmail.readonly");
      expect(code).toContain(g.endpoints.firstCall.url);
      expect(code).not.toMatch(/GOCSPX|client_secret\s*[:=]\s*["'][^"']+["']/); // never a literal secret
    }
    expect(ts).toContain("server.listen(8787");
    expect(py).toContain('HTTPServer(("localhost", 8787)');
    expect(curl).toContain("grant_type=refresh_token");
  });

  it("fills every text artifact from the inputs", () => {
    for (const k of ARTIFACTS.filter((a) => a !== "code")) {
      const a = textArtifact(k, g, inputs);
      expect(a.body.length, k).toBeGreaterThan(40);
      expect(a.body, k).not.toMatch(/\{\{\w+\}\}/);
    }
    expect(textArtifact("config", g, inputs).body).toContain(
      "Authorized redirect URIs: http://localhost:8787/oauth/callback",
    );
    expect(textArtifact("justification", g, inputs).body).toContain("gmail.readonly (restricted)");
  });
});
