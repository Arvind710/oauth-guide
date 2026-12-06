# oauth-path

Know the path to an approved OAuth app before you build. For any app your AI agent connects to, oauth-path says whether review applies to testers, your own organisation and public launch, how long it takes, what it costs and what blocks it, with evidence for every claim.

**Live:** [oauth-path-guides.vercel.app](https://oauth-path-guides.vercel.app) · **How it was built:** [/how-it-was-built](https://oauth-path-guides.vercel.app/how-it-was-built)

## 60-second tour

1. **Open a tested guide** from the home page (agent-made guides are listed separately below them), e.g. [Gmail](https://oauth-path-guides.vercel.app/guides/gmail). Answer three questions about your app; the page keeps only the steps you need, with the time to a first connection and to launch, who does each step (you, your agent, the provider, a customer's admin), a map of all steps, and the fix for each known problem. Hand the setup to your agent with one runbook. The four library guides (Gmail, GitHub, Notion, Shopify) use this timeline format, each tested end to end in the provider's console ([format](docs/guide-format.md)). Outlook stays in the earlier format and isn't listed: Microsoft blocked app registration without a tenant.
2. **Check a claim.** Every claim carries a tag: `T` tested hands-on, `T-probe` checked by a live request, `S` official source, `R` developer reports, `I` inferred, `?` unknown. Open one to see the quote and the page it came from.
3. **Ask the copilot** (right panel) "we submitted three weeks ago, what now?". It answers only from the guide, cites claims, and tracks where you are in the journey. Questions the guide doesn't cover get "not covered" and an offer to research them.
4. **Generate a guide for any app** from the home page, e.g. "Asana". A live agent researches official docs and developer reports, drafts the guide, and an independent self-check confirms, corrects or hedges each claim (about two minutes).
5. **Hand it to your coding agent:** the header's _Use with your agent_ menu connects it over MCP; every guide is also Markdown (`/guides/gmail.md`), the site has [`llms.txt`](https://oauth-path-guides.vercel.app/llms.txt), and `/api/mcp` serves guides over MCP.

## Run it

Requires Node.js 24 and pnpm 9.

```bash
pnpm install
pnpm dev
```

| Mode             | Set in `.env.local` (copy [`.env.example`](.env.example))                                    | What works                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Read-only        | nothing                                                                                      | Home, the four library guides, Markdown, `llms.txt`, error lookup (`/api/errors`, MCP), MCP reads |
| Local generation | `ANTHROPIC_API_KEY`                                                                          | Plus live guides and the copilot; storage in memory                                               |
| Full             | plus Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) and `IP_HASH_SALT` | Plus persistence, run replay, permalinks and shared rate limits                                   |

Checks (as CI runs them): `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm validate-guides && pnpm build`. Evaluation and upkeep: `pnpm eval --set dev`, `pnpm check-quotes`, `pnpm check-staleness`.

## Key decisions

All 35 decisions, with reasons, are in [architecture §1](docs/architecture.md#1-decisions); the product reasoning is in [product.md](docs/product.md).

- **Predictability, not click-paths.** The value is knowing review, effort, wait, cost and blockers per audience stage before you start, plus the agent/human split ([product §1](docs/product.md#1-context-and-implications)).
- **One pipeline for the library and the live agent** (A6). Library guides are the same pipeline's output, with hands-on evidence added and every human correction logged.
- **Claims are tagged and never silently dropped** (A13). The self-check (a stronger model) confirms, corrects from the source, or hedges to `?`; numbers that aren't in a quoted source are hedged by code.
- **The copilot navigates; the guide holds the facts** (A20). Every change lands as a new guide version.
- **Research, not console driving.** The live agent reads docs and runs credential-free probes; it never logs in to a provider console.

## Verification

- **[Fact-check of the library](docs/verification.md):** 50 claims drawn by stratum, checked by hand. 5 were confidently wrong as published (three from a Shopify docs rewrite); all are fixed, and similar claims across all guides were re-checked. 89 % of confident claims were right as published, against a 95 % target.
- **[Live evaluation](docs/eval-results/2026-12-06-heldout.md):** 8 apps kept back from tuning, scored once against an answer key committed beforehand. Pattern right on 7 / 8, median 114 s to a full guide, official source and every audience stage on 8 / 8, 0 invented URLs. One gate missed: one invented number (Xero); diagnosed and fixed, not re-run.
- **Drift:** `pnpm check-quotes` re-fetches all 901 cited quotes (0 missing); a weekly GitHub Action reports stale claims and quote drift.

## Limitations

- **Scope over budget.** Every feature in the design was built (A33), which took well beyond the planned 6–8 h; the [implementation plan](docs/implementation-plan.md) records time and spend per milestone.
- **Enterprise gates are untested hands-on.** Customer-admin consent (Microsoft tenants, Google Workspace, Salesforce orgs) is documented from sources; no tenant was available, and the Microsoft attempt was blocked without one.
- **Some providers are docs-only.** Hands-on tests covered Google, GitHub, Notion, Shopify and Microsoft (blocked). Outlook, Atlassian and every live guide rest on documentation and developer reports.
- **No Reddit.** Developer reports come from Hacker News, GitHub issues, Stack Overflow and provider forums; Reddit could not be read.
- **Live guides vary.** Each run researches afresh: on the held-out set, three of 22 stage verdicts were hedged as unknown where the answer was "no review", and one guide missed a pattern.

## License

[MIT](LICENSE)
