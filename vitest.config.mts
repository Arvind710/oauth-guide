import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: {
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    // Tests never write to the real spend ledger (.ledger/usage.jsonl).
    env: { LEDGER: "off" },
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    coverage: { provider: "v8", include: ["lib/**/*.ts"], reporter: ["text", "html"] },
  },
});
