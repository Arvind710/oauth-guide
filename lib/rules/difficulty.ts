import type { AccountType, Difficulty, StageFacts } from "@/lib/schema/guide";

/**
 * Difficulty per audience stage (A22). A published, deterministic rule:
 * rows are evaluated top-down and the first match wins (architecture §5.5).
 */
export const WAIT_HARD_ABOVE_DAYS = 7; // > 1 week
export const WAIT_VERY_HARD_ABOVE_DAYS = 56; // > 8 weeks
export const COST_VERY_HARD_ABOVE_USD = 1000;
export const PREREQUISITES_HARD_AT_LEAST = 2;

export interface DifficultyInput {
  facts: StageFacts;
  wait: { highDays?: number; unknown: boolean };
  /** The account type the developer stated, if any. Blocked applies only when stated. */
  accountType?: AccountType;
}

export interface DifficultyResult {
  level: Difficulty;
  reason: string;
}

export function computeDifficulty({ facts, wait, accountType }: DifficultyInput): DifficultyResult {
  if (accountType && facts.ineligibleAccountTypes.includes(accountType)) {
    return { level: "blocked", reason: `Blocked: a prerequisite excludes ${accountType} accounts.` };
  }

  const review = facts.reviewRequired !== false;
  const reviewNote = facts.reviewRequired === "unknown" ? " (review assumed: not confirmed)" : "";
  const waitUnknown = wait.unknown || wait.highDays === undefined;
  // Only a confirmed fee counts: providers rarely state "no fee", so "unknown" would inflate every rating.
  const fee = facts.anyFee === true;
  const prerequisites = facts.prerequisites.length;
  const entityOrPartner = facts.prerequisites.some((p) => p.kind !== "off_console");

  if (review) {
    const veryHard = [
      facts.securityAssessment === true && "security assessment required",
      !waitUnknown && wait.highDays! > WAIT_VERY_HARD_ABOVE_DAYS && `wait may exceed ${WAIT_VERY_HARD_ABOVE_DAYS / 7} weeks`,
      facts.oneOffCostUsd !== null && facts.oneOffCostUsd > COST_VERY_HARD_ABOVE_USD && `one-off cost above $${COST_VERY_HARD_ABOVE_USD}`,
      entityOrPartner && "legal-entity or partner-programme prerequisite",
    ].filter(Boolean); // prettier-ignore
    if (veryHard.length > 0)
      return { level: "very_hard", reason: `Very hard: review required${reviewNote} and ${veryHard.join(", ")}.` };

    const hard = [
      waitUnknown && "wait not published",
      !waitUnknown && wait.highDays! > WAIT_HARD_ABOVE_DAYS && "wait may exceed 1 week",
      fee && "a fee applies",
      prerequisites >= PREREQUISITES_HARD_AT_LEAST && `${prerequisites} off-console prerequisites`,
    ].filter(Boolean); // prettier-ignore
    if (hard.length > 0) return { level: "hard", reason: `Hard: review required${reviewNote} and ${hard.join(", ")}.` };

    return { level: "moderate", reason: `Moderate: review required${reviewNote} with a wait of 1 week or less.` };
  }

  const moderate = [
    prerequisites >= 1 && `${prerequisites} off-console prerequisite${prerequisites > 1 ? "s" : ""}`,
    fee && "a fee applies",
    facts.endUserWarning && "end users see an unverified-app warning",
  ].filter(Boolean);
  if (moderate.length > 0) return { level: "moderate", reason: `Moderate: no review, but ${moderate.join(", ")}.` };

  return { level: "easy", reason: "Easy: no review, fee, prerequisite or end-user warning." };
}
