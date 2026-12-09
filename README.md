# oauth-guide

**The whole path to an approved OAuth app, for any app your product connects to.** Type an app's name and get one guide: every step, how long it takes, the reviews and waits ahead, who does each step (you, your coding agent or the guide), and the source behind every fact.

**Live:** [oauth-guide-hub.vercel.app](https://oauth-guide-hub.vercel.app) · **Why it was built this way:** [docs/product-decisions.md](docs/product-decisions.md)

[![Watch the 53-second demo](docs/demo/poster.jpg)](https://oauth-guide-hub.vercel.app/demo.mp4)

## Who it's for

A developer building an AI agent or SaaS product that connects to other apps (Gmail, GitHub, Slack, HubSpot…). Each provider makes you register your own OAuth app, and the docs show how to create one but not what comes after: whether a review applies, how long it takes, what it costs and what will block you at launch. Developers usually find out at launch. This guide tells them before they build. Their coding agent can read the same guide.

## Try it in 2 minutes

1. **Open a tested guide**, e.g. [Gmail](https://oauth-guide-hub.vercel.app/guides/gmail). Answer three questions about your app: who owns it, who will connect, what it needs to do. The guide keeps only the steps you need, with the time to a first working connection and to launch.
2. **Work through the steps.** Each says what to click, what you should see, and the fix if you don't. Tick steps done; open a fact to see its quote and source.
3. **Hand the setup to your coding agent** ("Hand the setup to your agent"): a runbook it can follow, or the guide over MCP. The console forms are its job; sign-in, terms, secrets and submitting for review stay yours.
4. **Ask the copilot** (top right) when stuck: paste an error or a screenshot. It answers only from the guide.
5. **Get a guide for any other app** from the home page, e.g. "Asana". An agent researches the provider's docs and developer reports, checks every claim against its source and writes the guide in 2 to 4 minutes. You watch it work; a guide made for the same app in the last 7 days opens at once.

## How it works

Six fixed steps, the same for every app ([architecture](docs/architecture.md)):

| Step       | Who                         | What it does                                                                                                                                    |
| ---------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Identify | Claude Sonnet               | Works out which app and company you mean; asks "Did you mean…" if unclear                                                                       |
| 2 Research | Claude Sonnet + web search  | Reads the provider's official docs first, then developer posts (Stack Overflow, GitHub issues, forums); searches again for what's still missing |
| 3 Test     | Code, no AI                 | Requests the provider's public sign-in addresses, without logging in, to confirm they exist                                                     |
| 4 Draft    | Claude Sonnet               | Writes every fact as a claim with its source link and exact quote                                                                               |
| 5 Check    | Claude Opus                 | Checks each claim against its quote; anything unsupported becomes "unknown"                                                                     |
| 6 Compose  | Claude Sonnet + fixed rules | Turns checked claims into steps with time and who does each; anything unsourced is dropped                                                      |

Every claim carries a tag: **T** tested by hand, **S** official source, **R** developer reports, **I** inferred, **?** unknown.

## How we tested it

- **Four setups done end to end** in the providers' consoles (Gmail, GitHub, Notion, Shopify), with an AI browser agent (Claude in Chrome) filling in the websites and a person doing sign-in, terms, the secret and consent. Every finding and screenshot is in the [run logs](docs/evidence/hands-on/); each test app was deleted the same day. These four are the tested guides.
- **The agent against our own setups.** The agent wrote guides for the same four apps, graded by hand ([results](docs/eval-results/2026-12-07-gold-after-fixes.md#against-the-tested-guides-graded-by-hand-2026-12-09)): the right approval process 4 of 4; 65 % of our steps; the right person for 80 % of those; time ranges matching for 54 %; 7 of 11 hurdles warned about. It gets the path and the big hurdles; it misses small console steps.
- **Apps it had never seen**, scored once against answer keys committed before the run ([first 8](docs/eval-results/2026-12-06-heldout.md), [second 8](docs/eval-results/2026-12-07-heldout2.md)): the right setup pattern on 7 of 8, then 8 of 8. In the second set, whether approval is needed for each kind of user was right 19 of 23 times (the 4 misses say "unknown"; none wrong). One invented number in the first set (fixed), none in the second.
- **[Fact-check](docs/verification.md)** of 50 claims drawn from the tested guides: 5 were confidently wrong as published (three from a Shopify docs rewrite); all fixed, and similar claims re-checked.
- **Copilot:** 62 of 65 test questions answered correctly from the guide ([results](docs/eval-results/2026-12-07-lab-copilot.md)).
- **Drift:** `pnpm check-quotes` re-fetches every cited quote; a weekly GitHub Action reports stale claims.

## Run it locally

Requires Node.js 24 and pnpm 9.

```bash
pnpm install
pnpm dev
```

| Mode             | Set in `.env.local` (copy [`.env.example`](.env.example))                                    | What works                                                    |
| ---------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Read-only        | nothing                                                                                      | Home, the four tested guides, Markdown, `llms.txt`, MCP reads |
| Local generation | `ANTHROPIC_API_KEY`                                                                          | Plus new guides and the copilot; storage in memory            |
| Full             | plus Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) and `IP_HASH_SALT` | Plus saved guides, permalinks and shared rate limits          |

To watch a run without paying for one: `ANTHROPIC_API_KEY=replay AGENT_REPLAY=github pnpm dev` replays a recorded run (development only; no API calls). Leave the Upstash variables empty so local runs never write to a shared store.

Checks, as CI runs them: `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm validate-guides && pnpm build`.

## Project layout

| Path          | What's there                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| `app/`        | Pages and API routes (Next.js 16): home, `/guides/[slug]`, `/runs/[id]`, `/api/runs`, `/api/mcp`, `/api/logo` |
| `components/` | Guide page (`lab/`), run page (`run/`), home, copilot                                                         |
| `lib/agent/`  | The six-step pipeline, probes, owner rules, converter to the step-by-step format                              |
| `lib/lab/`    | Guide logic: answers → steps, times, key figures                                                              |
| `data/lab/`   | The four tested guides                                                                                        |
| `docs/`       | Product reasoning, architecture decisions (A1–A44), evaluation plan and results, evidence                     |
| `tests/`      | 610 tests (Vitest), including recorded agent runs                                                             |

## Key decisions

All decisions, with reasons, are in [architecture §1](docs/architecture.md#1-decisions); the product reasoning is in [product.md](docs/product.md).

- **Predictability, not click-paths.** The value is knowing review, effort, wait, cost and blockers before you start, and who does each step.
- **One pipeline for every guide.** Tested guides add hands-on evidence on top; every correction is logged.
- **Claims are checked and never silently dropped.** A second, stronger model confirms, corrects or marks each claim unknown; numbers not in a quoted source are hedged by code.
- **Research, not console driving.** The agent reads docs and runs credential-free checks; it never signs in. Your coding agent fills in the console forms; sign-in, terms, secrets and review stay yours.
- **The copilot navigates; the guide holds the facts.** It answers only from the guide and offers research for anything else.

## Limitations

- **No developer has launched with a guide yet.** Success is measured against our own setups, not real use; the per-step "how long did it take?" answers will show more.
- **Generated guides miss small steps** (65 % of our tested steps) and guess time for steps no page times.
- **Enterprise approval is untested by hand.** Customer-admin consent (Microsoft tenants, Google Workspace) comes from sources; Microsoft registration was blocked without a work account.
- **Nothing was submitted for review**, so review waits are reported, not observed.
- **No Reddit.** Developer reports come from Stack Overflow, GitHub issues, Hacker News and provider forums.

## License

[MIT](LICENSE)
