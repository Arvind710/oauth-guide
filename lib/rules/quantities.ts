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
  new RegExp(String.raw`\b${NUMBER}(?:\s*|-)(?:${UNITS.join("|")})(?![a-z])`, "i"), // "10 days", "10-day"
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

const WORD_NUMBERS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", fifteen: "15", twenty: "20", thirty: "30", forty: "40", fifty: "50", sixty: "60", ninety: "90", hundred: "100",
}; // prettier-ignore

/** The numbers in a quantity, without thousands separators: "10,000 users" → ["10000"]. */
export const numbersIn = (q: string) => [...q.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => m[0].replace(/,/g, ""));

/**
 * Quantities in a claim whose numbers appear in neither its basis nor its
 * quoted sources (spelled-out numbers in the sources count: "five users"
 * supports "5 users"). Used by the self-check (a confident claim with one is
 * hedged) and by the evaluation's invented-number count (LE-2).
 */
export function unsupportedQuantities(claim: { text: string; basis?: string; sources: { quote: string }[] }): string[] {
  const support = [claim.basis ?? "", ...claim.sources.map((s) => s.quote)]
    .join(" ")
    .replace(/(\d),(\d)/g, "$1$2")
    .replace(/\b[a-z]+\b/gi, (w) => WORD_NUMBERS[w.toLowerCase()] ?? w);
  return findQuantities(claim.text).filter((q) => {
    const nums = numbersIn(q);
    return (
      nums.length > 0 && !nums.every((n) => new RegExp(`(^|[^\\d.])${n.replace(".", "\\.")}(?![\\d])`).test(support))
    );
  });
}
