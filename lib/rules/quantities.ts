/**
 * Detects quantities in text: durations, money, percentages and counts of
 * people or things. Used by INV-1 (no quantities in free text), INV-3 (a
 * quantity needs a basis) and the invented-number check in the evaluation.
 *
 * Bare numbers are deliberately not quantities: they appear in version names
 * ("OAuth 2.0", "v3"), status codes ("Error 403") and identifiers ("AADSTS16000").
 */
const NUMBER = String.raw`\d+(?:[.,]\d+)*(?:\s*(?:–|-|to)\s*\d+(?:[.,]\d+)*)?`;
const UNITS = [
  "business days?", "days?", "weeks?", "months?", "years?", "hours?", "hrs?", "minutes?", "mins?", "seconds?", "secs?",
  "users?", "test users?", "people", "accounts?", "apps?", "requests?", "calls?", "tokens?", "installs?", "connections?",
  "percent", "%",
]; // prettier-ignore

const PATTERNS: RegExp[] = [
  new RegExp(String.raw`\b${NUMBER}\s*(?:${UNITS.join("|")})(?![a-z])`, "i"),
  new RegExp(String.raw`[$€£¥₹]\s?${NUMBER}`),
  new RegExp(String.raw`\b${NUMBER}\s?(?:USD|EUR|GBP|INR|JPY|dollars?)\b`, "i"),
  new RegExp(String.raw`\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:business\s+)?(?:days?|weeks?|months?|years?|hours?)\b`, "i"),
]; // prettier-ignore

export function findQuantities(text: string): string[] {
  const found: string[] = [];
  for (const pattern of PATTERNS) {
    const global = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
    for (const match of text.matchAll(global)) found.push(match[0].trim());
  }
  return found;
}

export const hasQuantity = (text: string) => findQuantities(text).length > 0;
