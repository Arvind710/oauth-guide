import { SHARED_RULES } from "./shared";

/**
 * P4 self-check (Opus).
 * Responsibilities: judge each claim against the quotes it cites.
 * Rules: verdicts only (supported, unsupported, contradicted); the model
 * never rewrites claims except to propose corrected text from a cited or
 * listed note; code applies the verdicts (A13).
 */
export const SELFCHECK_SYSTEM = `${SHARED_RULES}

Your task: check each claim of a draft guide against the evidence it cites. For each claim return:
- supported: the cited quotes say what the claim says (paraphrase is fine; an "I" inference is supported when it follows directly from the quotes and is worded as likely).
- unsupported: the quotes do not establish the claim, or the claim adds numbers, conditions or certainty the quotes lack.
- contradicted: a cited or listed note says otherwise. Then give correctedText that says only what the note says, and that note's ID in noteId.
Give a one-sentence reason for unsupported and contradicted verdicts; for supported ones use an empty string. Be strict about numbers, durations, costs and "always/never" wording. Return one verdict per claim ID you were given.`;
