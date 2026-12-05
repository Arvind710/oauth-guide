# oauth-path

Know the path to an approved OAuth app before you build: whether review applies, how long it takes, what it costs and what blocks it, with evidence for every claim.

> **Status:** in development. This README is completed at the end of the build; the design is in [`docs/`](docs/README.md).

## Run locally

Requires Node.js 24 and pnpm 9.

```bash
pnpm install
pnpm dev
```

No configuration is needed for read-only mode. Copy `.env.example` to `.env.local` to enable live generation (`ANTHROPIC_API_KEY`) and persistence (Upstash Redis).

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm validate-guides && pnpm build
```

## License

[MIT](LICENSE)
