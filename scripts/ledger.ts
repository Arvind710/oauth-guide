/** Print API spend from the local ledger, by milestone and in total. Usage: pnpm ledger */
import { DEFAULT_BUDGET_USD, readLedger } from "@/lib/ledger";

async function main() {
  const entries = await readLedger();
  const by = new Map<string, number>();
  for (const e of entries) by.set(e.milestone, (by.get(e.milestone) ?? 0) + e.costUsd);
  const total = entries.reduce((s, e) => s + e.costUsd, 0);
  const budget = Number(process.env.LEDGER_BUDGET_USD ?? DEFAULT_BUDGET_USD);
  for (const [m, c] of by) console.log(`${m.padEnd(8)} $${c.toFixed(2)}`);
  console.log(`${"total".padEnd(8)} $${total.toFixed(2)} of $${budget} (${entries.length} calls)`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
