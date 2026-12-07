# Contributing

## Set up

```bash
pnpm install
cp .env.example .env.local   # ANTHROPIC_API_KEY only if you run the agent or the copilot
pnpm dev
```

Without `UPSTASH_*` variables, storage is in memory. **Never point local research at production storage**: leave the `UPSTASH_*` variables blank when you run `pnpm generate` or `pnpm eval`.

## Before a pull request

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm validate-guides && pnpm build
```

CI runs the same checks plus a secrets scan. The pull request template asks for the decisions served (`docs/architecture.md`), the edge cases covered (`docs/edge-cases.md`) and any API spend.

## Changing a guide

- **Tested guides** (`data/lab/*.json`) are built by `scripts/lab/build-*.mjs`; edit the build script, not the JSON, and keep every claim's evidence tag honest: `T` only for what was seen hands-on.
- **Generated guides** come from the research agent. A change to the guide format must reach both: `tests/lab/feature-parity.test.tsx` fails if a feature shows on tested guides but not generated ones.
- Corrections from readers arrive as "Guide correction" issues; record each in `docs/evidence/library-corrections.md`.

## Paid runs

Anything that calls the Anthropic API (`pnpm generate`, `pnpm eval`, `pnpm lab-copilot-eval`, `pnpm copilot-check`) is recorded in the local spend ledger (`pnpm ledger`). Eval answer keys are committed before the run they score.
