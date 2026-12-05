import { describe, expect, it } from "vitest";
import { computeDifficulty, type DifficultyInput } from "@/lib/rules/difficulty";
import type { StageFacts } from "@/lib/schema/guide";

const base: StageFacts = {
  reviewRequired: false,
  securityAssessment: false,
  anyFee: false,
  oneOffCostUsd: 0,
  prerequisites: [],
  endUserWarning: false,
  ineligibleAccountTypes: [],
  claimIds: [],
};
const prereq = (kind: "off_console" | "legal_entity" | "partner_programme" = "off_console") => ({ kind, claimId: "p" });
const run = (
  facts: Partial<StageFacts>,
  wait: DifficultyInput["wait"] = { highDays: 0, unknown: false },
  accountType?: DifficultyInput["accountType"],
) => computeDifficulty({ facts: { ...base, ...facts }, wait, accountType }).level;
const review = { reviewRequired: true as const };
const days = (highDays: number) => ({ highDays, unknown: false });

describe("difficulty rule (A22), row by row", () => {
  it.each([
    ["nothing applies", {}, days(0), "easy"],
    ["no review, one off-console prerequisite", { prerequisites: [prereq()] }, days(0), "moderate"],
    ["no review, two prerequisites (still moderate)", { prerequisites: [prereq(), prereq()] }, days(0), "moderate"],
    ["no review, confirmed fee", { anyFee: true }, days(0), "moderate"],
    ["no review, end-user warning", { endUserWarning: true }, days(0), "moderate"],
    ["no review, fee unknown is not counted", { anyFee: "unknown" }, days(0), "easy"],
    ["review, wait exactly 1 week", review, days(7), "moderate"],
    ["review, wait 8 days", review, days(8), "hard"],
    ["review, wait unknown", review, { unknown: true }, "hard"],
    ["review, wait missing upper bound", review, { unknown: false }, "hard"],
    ["review, confirmed fee", { ...review, anyFee: true }, days(1), "hard"],
    ["review, two off-console prerequisites", { ...review, prerequisites: [prereq(), prereq()] }, days(1), "hard"],
    ["review, one off-console prerequisite", { ...review, prerequisites: [prereq()] }, days(1), "moderate"],
    ["review, wait exactly 8 weeks", review, days(56), "hard"],
    ["review, wait 57 days", review, days(57), "very_hard"],
    ["review, security assessment", { ...review, securityAssessment: true }, days(1), "very_hard"],
    ["review, assessment unknown is not counted", { ...review, securityAssessment: "unknown" }, days(1), "moderate"],
    ["review, cost exactly $1,000", { ...review, oneOffCostUsd: 1000 }, days(1), "moderate"],
    ["review, cost $1,001", { ...review, oneOffCostUsd: 1001 }, days(1), "very_hard"],
    ["review, legal-entity prerequisite", { ...review, prerequisites: [prereq("legal_entity")] }, days(1), "very_hard"],
    ["review, partner programme", { ...review, prerequisites: [prereq("partner_programme")] }, days(1), "very_hard"],
    ["no review, legal-entity prerequisite", { prerequisites: [prereq("legal_entity")] }, days(0), "moderate"],
    ["review unknown is treated as required", { reviewRequired: "unknown" }, days(8), "hard"],
  ] as const)("%s → %s", (_name, facts, wait, expected) => {
    expect(run(facts as Partial<StageFacts>, wait)).toBe(expected);
  });
});

describe("Blocked for your account type", () => {
  it("applies only when the stated account type is ineligible, and takes precedence", () => {
    const facts = { ...review, securityAssessment: true, ineligibleAccountTypes: ["personal" as const] };
    expect(run(facts, days(90), "personal")).toBe("blocked");
    expect(run(facts, days(90), "company")).toBe("very_hard");
    expect(run(facts, days(90), undefined)).toBe("very_hard");
  });
});

describe("difficulty reasons", () => {
  it("names every condition that fired, and flags an assumed review", () => {
    const r = computeDifficulty({
      facts: { ...base, reviewRequired: "unknown", anyFee: true, prerequisites: [prereq(), prereq()] },
      wait: { unknown: true },
    });
    expect(r.reason).toBe(
      "Hard: review required (review assumed: not confirmed) and wait not published, a fee applies, 2 off-console prerequisites.",
    );
  });

  it("explains easy and blocked results", () => {
    expect(computeDifficulty({ facts: base, wait: days(0) }).reason).toMatch(/^Easy:/);
    expect(
      computeDifficulty({
        facts: { ...base, ineligibleAccountTypes: ["personal"] },
        wait: days(0),
        accountType: "personal",
      }).reason,
    ).toBe("Blocked: a prerequisite excludes personal accounts.");
  });
});
