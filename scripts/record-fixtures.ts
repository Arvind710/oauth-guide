/**
 * Record replay fixtures (M3): GitHub, Gmail and one app without OAuth 2.0.
 * Each run is paid and written to the ledger. Usage: pnpm record-fixtures
 */
import { execFileSync } from "node:child_process";

const FIXTURES: [query: string, name: string][] = [
  ["GitHub", "github"],
  ["Gmail", "gmail"],
  ["OpenWeatherMap", "openweathermap-not-oauth2"],
];

for (const [query, name] of FIXTURES) {
  console.log(`\n=== ${query} → tests/fixtures/runs/${name}.json`);
  execFileSync("pnpm", ["-s", "generate", query, "--record", name], { stdio: "inherit" });
}
