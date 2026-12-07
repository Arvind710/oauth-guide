import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Local API spend ledger (implementation plan §6). Every local run appends
 * one line per model call to `.ledger/usage.jsonl` (gitignored). The budget
 * guard refuses work that would exceed the budget. Deployed functions don't
 * write here (no writable disk); their usage is stored in each guide's meta.
 */
export const LEDGER_FILE = path.join(process.cwd(), ".ledger", "usage.jsonl");
/** $25 at the start, $35 after M8, $55 final (maintainer, 2026-12-07); production runs count against it by estimate. */
export const DEFAULT_BUDGET_USD = 55;

export interface LedgerEntry {
  at: string;
  milestone: string;
  purpose: string;
  stage: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearches: number;
  costUsd: number;
}

export const ledgerEnabled = () => process.env.VERCEL === undefined && process.env.LEDGER !== "off";

export async function recordUsage(entry: LedgerEntry, file = LEDGER_FILE): Promise<void> {
  // The ledger is local-only (never on Vercel): keep these paths out of the server trace.
  await mkdir(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
  await appendFile(/*turbopackIgnore: true*/ file, `${JSON.stringify(entry)}\n`);
}

export async function readLedger(file = LEDGER_FILE): Promise<LedgerEntry[]> {
  const text = await readFile(/*turbopackIgnore: true*/ file, "utf8").catch(() => "");
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as LedgerEntry);
}

export async function spentUsd(file = LEDGER_FILE): Promise<number> {
  return (await readLedger(file)).reduce((sum, e) => sum + e.costUsd, 0);
}

export class BudgetExceededError extends Error {}

export async function assertBudget(
  estimateUsd: number,
  options: { budgetUsd?: number; allowOverBudget?: boolean; file?: string } = {},
): Promise<{ spent: number; remaining: number }> {
  const budget = options.budgetUsd ?? Number(process.env.LEDGER_BUDGET_USD ?? DEFAULT_BUDGET_USD);
  const spent = await spentUsd(options.file);
  const remaining = budget - spent;
  if (estimateUsd > remaining && !options.allowOverBudget)
    throw new BudgetExceededError(
      `Budget guard: this needs ~$${estimateUsd.toFixed(2)} but only $${remaining.toFixed(2)} of $${budget} remains. ` +
        "Re-run with --allow-over-budget only after the maintainer agrees.",
    );
  return { spent, remaining };
}
