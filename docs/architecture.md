# Architecture

> **Status:** Accepted · **Last updated:** 2026-12-06 · **Owner:** project maintainer
>
> **Summary.** oauth-guide is a Next.js application on Vercel that serves evidence-tagged guides to a provider OAuth app a developer's users can actually connect to. One agent pipeline (Claude via the Messages API, with Anthropic's server-side web search and fetch) produces both a reviewed **library** of guides and **live** guides for any app on request. Every guide is claim-level JSON: each claim carries an evidence tag, its sources and a self-check result, and HTML, Markdown and MCP views are all renders of that JSON. A copilot panel acts as a **journey navigator** over the guide without ever becoming a second source of truth. This document records every architecture decision with its reason and trace, and specifies the contracts (data model, pipeline stages, API, storage, CI/CD) needed to build the system without further questions.

---

## Contents

- [0. How to read this document](#0-how-to-read-this-document)
- [1. Decisions](#1-decisions)
- [2. System context](#2-system-context)
- [3. Repository layout and components](#3-repository-layout-and-components)
- [4. Data model](#4-data-model)
- [5. Pipeline](#5-pipeline)
- [6. Copilot (journey navigator)](#6-copilot-journey-navigator)
- [7. Runtime and API](#7-runtime-and-api)
- [8. Storage](#8-storage)
- [9. Sharing and export](#9-sharing-and-export)
- [10. Product journeys](#10-product-journeys)
- [11. Library build flow](#11-library-build-flow)
- [12. Security and privacy](#12-security-and-privacy)
- [13. Failure modes](#13-failure-modes)
- [14. CI/CD](#14-cicd)
- [15. Demo and reviewer setup](#15-demo-and-reviewer-setup)
- [16. Observability and metrics](#16-observability-and-metrics)
- [17. Traceability](#17-traceability)
- [18. Assumptions, open questions, non-goals, risks](#18-assumptions-open-questions-non-goals-risks)
- [Appendix A. Coverage matrix](#appendix-a-coverage-matrix)

---

## 0. How to read this document

**Inputs.** This document implements the Decision / output boxes of [`product.md`](product.md), steps 10–16, including the [step 14 decision update](product.md#14-solution-specification). Goals G1–G9 are defined in [product.md §2](product.md#2-goal-scope-constraints).

**Identifier legend.**

| Prefix | Meaning | Defined in |
|---|---|---|
| A1–A44 | Architecture decisions | [§1](#1-decisions) |
| G1–G9 | Product goals | [product.md §2](product.md#2-goal-scope-constraints) |
| S0–S12 | States of the developer's journey to an approvable OAuth app | [product.md §4](product.md#4-developer-journey-state-network) |
| P1–P6 | Provider patterns | [product.md §4](product.md#4-developer-journey-state-network) |
| A1–D2 (KPI) | KPI leaves, always written "KPI A2" etc. in this document | [product.md §5](product.md#5-kpi-tree) |
| H1–H9, F1–F6 | Hypotheses, discovered findings | [product.md §9–10](product.md#10-hands-on-tests) |
| S#, R#, DR#, GC#, GH#, N#, M# | Sources: official, reported, developer reports, hands-on (Google console, GitHub, Notion, Microsoft) | [product.md appendix](product.md#appendix-sources) |
| P0–P5 | Pipeline stages | [§5](#5-pipeline) |

**Evidence tags** on claims: `T` tested hands-on · `T-probe` observed by an automated, credential-free probe · `S` official source · `R` reported source · `I` inferred · `?` unverified or conflicting.

**Normative language.** "Must" marks a contract that tests or CI enforce; "should" marks a default that may change with a recorded reason.

---

## 1. Decisions

The single decision log for the system (there is no separate ADR folder). "Trace" points to the product step or goal each decision serves.

### 1.1 Platform and agent

| # | Decision | Reason | Trace |
|---|---|---|---|
| A1 | **Next.js (App Router) + TypeScript on Vercel**, Node.js runtime (no Edge). The Hobby plan is assumed, so the function duration cap is **300 s**. | One codebase for UI, API and agent; zero-config streaming; a public link in minutes. Node is Vercel's recommended runtime and has no 25 s first-byte limit. | G1, G4, G8 |
| A2 | **Messages API workflow**: fixed, code-orchestrated stages; the model uses Anthropic's **server-side tools** `web_search_20260318` and `web_fetch_20260318` inside stages. No Managed Agents, no external search vendor. | Fixed stages make streaming per section possible and guarantee the self-check always runs. Server tools need no extra vendor or key, and every result carries a URL we can cite. | product step 13 (O3), G4 |
| A3 | **Models:** `claude-sonnet-5-5` for resolve, research, draft and copilot; `claude-opus-5-5` at effort `medium` for the **self-check only** (lowered from `high` after M3 cost measurements; see implementation-plan §6). Server-side refusal fallback (`fallbacks: "default"`) on both. The client handles `stop_reason` values `refusal`, `pause_turn` and `max_tokens`. | Sonnet for speed and cost (~$0.40 per guide); Opus where judgement decides what is stated confidently. | Accuracy guardrail (KPI tree), G4 |
| A31 | **Sources for unfamiliar apps:** policy from official docs (A12); mechanics from credential-free probes (A21); exact toolkit scopes and auth scheme from **Composio's toolkit metadata**, if that endpoint is confirmed during implementation, otherwise dropped and logged. **No provider login, ever.** Provider MCP servers and management APIs were considered and rejected: they expose product data rather than review policy, and they need an existing OAuth app and credentials. | Policy only exists in documentation; probes are the safe form of "attempt". | G7, product step 13 (O5 cut) |

### 1.2 Data, storage, freshness

| # | Decision | Reason | Trace |
|---|---|---|---|
| A4 | **Upstash Redis** (Vercel Marketplace) stores live guides, run event logs, rate-limit counters, feedback and the error index. **Library guides are JSON files in the repository.** | One store covers persistence and rate limiting; the library stays versioned and reviewable in git. | G1 |
| A5 | **Freshness:** a cached live guide is served for **7 days**, with a "Regenerate" action. Versioned permalinks never break. | Fast, stable links during review windows; regeneration bounds staleness. | G1, product step 16 (policy drift) |
| A7 | **Claim-level JSON**, validated with Zod. HTML, Markdown and MCP responses are renders of the same object. | Tags can be validated, claims can be sampled for verification, and every channel shows identical content. | Accuracy guardrail, G6 |
| A11 | **Composio managed-app status** comes from a repository snapshot `data/composio-managed.json` (with its fetch date) and a refresh script. | Instant and offline; the guide cites the snapshot date. | KPI A1 |
| A14 | **Guide unit = product** (Gmail, Google Drive, Outlook, Teams). Provider-level facts (e.g. Google verification and security assessment) are a shared **ProviderPath** reused across that provider's products. | Matches Composio toolkit naming and how developers search; products differ mainly in scopes. | product step 14 |
| A28 | **Slugs = Composio toolkit slugs** (`gmail`, `github`, `notion`, …). A generated slug is used only when Composio has no toolkit. | One-to-one mapping to toolkit pages (embedding); enables the supply-health metric. | product step 15, step 16 (GTM) |

### 1.3 Pipeline behaviour and evidence

| # | Decision | Reason | Trace |
|---|---|---|---|
| A6 | **Library = same pipeline + evidence pack + human review.** Each library app's hands-on log is converted to an evidence pack injected as `T` facts; the output is reviewed, corrected and committed; every correction is logged. | "Automate yourself first": the library and the live agent share one pipeline, and corrections feed the verification sample. | product step 13 (O3+O4), G6, G7 |
| A12 | **Source policy:** official provider docs first (`S`); reported sources (`R`) only for what official docs don't state (waits, costs, rejections). A number with no source becomes "unknown + how to find out". | Providers rarely publish waits and costs; `R` fills gaps but is always labelled. | product step 6, KPI B2 |
| A13 | **Self-check never deletes silently.** Unsupported → re-tagged `?` with the reason; contradicted → rewritten from the source and logged as a correction; unsourced number → "unknown". Every change is listed in the guide's Evidence section. | Shows what remains uncertain instead of hiding it. | Accuracy guardrail, G6 |
| A15 | **Ambiguous input** → best match, with the assumption stated ("Assumed: Zoom Meetings API, developers.zoom.us") and 1–2 "Did you mean" links that start a new run. | No blocking step in a live flow; the assumption is visible. | G4 |
| A21 | **Live credential-free probes**, run in code (not by the model): fetch the provider's OAuth/OIDC discovery documents and request its authorize endpoint with a dummy `client_id`, recording URL, time, status and the error returned. Results are tagged `T-probe`. They never sign in, register or submit. | Closes "investigate and attempt" for apps outside the library, with zero credential risk. | G7 |
| A22 | **Difficulty per audience stage** (Easy · Moderate · Hard · Very hard · **Blocked for your account type**) is computed by a **published deterministic rule** ([§5.5](#55-derived-fields-difficulty-do-this-next-error-index)), not by the model. | Consistent and explainable; a model's opinion would drift between runs. | G2, KPI A2 |
| A24 | **"Do this next"** is one action per guide view, derived deterministically from the developer's stage ([§5.5](#55-derived-fields-difficulty-do-this-next-error-index)). | "Know what to do next" needs one answer, not a list. | G2 |
| A34 | **Pain-point additions to the guide:** (1) a "Your options" block plus the input "does restricted data touch your servers?" (security-assessment branch, DR7, DR13); (2) the Blocked difficulty level with its way out (DR10); (3) a `trigger` per stage (product insight I3); (4) an end-user briefing note (F1, F2); (5) dev / staging / prod apps; (6) an "After approval" block with recurring obligations and re-review triggers. | Each closes a gap found by checking the plan against the journey and the developer evidence. | product step 14 update |

### 1.4 Experience

| # | Decision | Reason | Trace |
|---|---|---|---|
| A8 | **Live view:** an activity feed plus sections that appear as they are drafted; the self-check then marks claims confirmed, downgraded or corrected. | Shows the agent working, which matters when someone watches a run. | G4, G7 |
| A9 | **Inputs:** app name or URL, plus a collapsed "Tailor it" panel (audience, use case, account type, restricted data on servers). Blank fields use stated defaults (public, typical agent use), and all audience branches are shown. | Precise verdicts without a blocking form. | product insight I2 |
| A20 | **Copilot panel** on the right of every guide page. The guide is the single source of truth: every change lands as a new guide version, and the chat never holds facts of its own. Tools: `set_stage`, `retailor_guide`, `research_followup`, `find_error`, `draft_admin_note` (plus `draft_reviewer_reply`, A32); every turn ends with an `answer` tool (planned as `ask_guide`, [§6](#6-copilot-journey-navigator) "As built"). Timeline guides have their own copilot (A38). | Natural-language access without a second, unverifiable source of truth. | G2, G3 |
| A32 | **The copilot is a journey navigator.** "Where are you?" (quick picks or free text) maps to S0–S12 through a fixed table; "Do this next", highlighted blockers and greyed-out finished steps follow the stage. Progress lives in the browser and is shareable through the URL; chat stays in the browser. An uncovered question gets "Research it? (~30 s)" and runs only on confirmation. During a live run the panel is read-only narration. | Serves the slow weeks of the journey (S8 waiting, S9 reviewer questions), not only day 1. | product step 4 (S8, S9), G2 |
| A23 | **Error lookup:** blocker claims store their literal error strings (e.g. `Error 403: access_denied`, `AADSTS16000`), indexed across library and live guides. Reachable from the home page and the copilot. | Serves developers who arrive already blocked. | G2, finding F4 |
| A25 | **In-app OAuth primer** on the home page: developer → OAuth app → end users' connections; managed vs. your own (139 / 548, with snapshot date). | Gives a first-time reader the domain model in one screen. | product step 1 |
| A26 | **Submission checklist** at the public stage (homepage, privacy policy, demo video, scope justification, security assessment where applicable). | Restores product step 8's "submission package". | KPI C2, C3 |
| A27 | **"Did this match your experience?"** per stage, one click, stored per guide version. | Makes the north star (path accuracy) measurable after launch. | product step 3, step 15 |
| A10 | **Abuse limits:** 5 generations per IP per hour; 100 per day globally; 30 copilot messages per IP per hour. Viewing cached or library guides is never limited. | A public link with paid model calls. | G8 |

### 1.5 Sharing

| # | Decision | Reason | Trace |
|---|---|---|---|
| A29 | **Share menu** modelled on Composio's docs page menu: copy link (latest or version permalink) with Open Graph preview and generated image; copy page as Markdown; view as Markdown (`/guides/{slug}.md`); site-wide `/llms.txt`; open in Claude / ChatGPT / Perplexity; copy MCP server URL; connect to Cursor / VS Code. | One channel per reader: a human, a teammate in Slack, a coding agent. Native to how Composio's docs already share. | G1, persona B |
| A30 | **MCP server** at `/api/mcp` with tools `list_guides`, `get_guide`, `find_error`, `generate_guide`. Reads are open; generation follows A10. **Reverses the product step 13 cut of O6.** | Coding agents are a named reader (persona B), and MCP is their native channel. | G1, G3, product step 14 update |

### 1.6 Engineering and delivery

| # | Decision | Reason | Trace |
|---|---|---|---|
| A16 | **CI/CD:** GitHub Actions for checks; Vercel Git integration for deploys (a preview per pull request, production on `main`); `main` is protected. Merge gates: typecheck, lint, build, unit tests (no LLM calls), guide-data validation, secret scan. The LLM evaluation runs only on manual dispatch. A weekly scheduled health job runs without LLM calls. | Every merge is deployable and checked; model spend happens only on purpose. | G8, accuracy guardrail |
| A17 | **Name:** `oauth-guide` (repository, package, page title, MCP server; site `oauth-guide-hub.vercel.app`, since `oauth-guide.vercel.app` belongs to another account). Renamed from `oauth-path` on 2026-12-07; `oauth-path-guides.vercel.app` stays as an alias so shared links work. Hands-on records keep the names used at the time. | A guide is what the developer gets; "path" was our own word. | — |
| A18 | **Document depth:** contracts and diagrams; prompts are specified as responsibilities and rules, with the full text living in code. | Prompts change during tuning; contracts don't. | — |
| A19 | **Engineering conventions:** pnpm with a committed lockfile; Node 24 LTS pinned (`engines`, `.nvmrc`); TypeScript `strict`; environment validated with Zod at startup; `.env.example` committed; ESLint + Prettier + Vitest enforced in CI (no pre-commit hooks: CI is the single gate); Conventional Commits; a pull-request template (tests, evidence tags on new claims, no secrets); Dependabot (npm and Actions, weekly); MIT `LICENSE`; `SECURITY.md`. | Standard, reviewable hygiene with no local setup friction. | G8 |
| A33 | **Scope: every feature in this document is in scope.** The implementation plan sets build order only (core first). The risk against the 6–8 h budget is stated in the README's limitations. | Owner's decision. | G9 (stated risk) |
| A35 | **Demonstrability:** (a) a demo runbook with rehearsal on the development app set, never the held-out evaluation set (prompt tuning only, nothing pre-cached), a pre-demo health check and defined graceful failure; (b) reviewer-runnable setup: library pages need **zero secrets**, live generation needs **only `ANTHROPIC_API_KEY`**, and Redis is optional with an in-memory fallback labelled "not persisted"; (c) fixed contracts for the README and the "How this was built" page. | A reviewer can run it, watch it and audit it without asking. | G4, G6, G8 |
| A39 | **Guides check their own sources.** Each guide page fetches `/api/guides/{slug}/health`; when the last check is over a week old, the route re-reads the cited pages after responding (`after()`, a Redis lock per guide per week) and stores which claims' quotes are gone (`health:quotes:{slug}`). Chosen over a scheduled job: no secret, no new trigger, and only guides people open are checked. The weekly GitHub job still reports the library. Exact labels and expected results in agent guides must appear in the step's cited claims (code check, like numbers); pass B adds dated forum error reports. | f1, g1, h (review 2026-12-07) |
| A40 | **The probes also read the provider's MCP server.** P2b tries `mcp.{domain}` for each probed domain: protected-resource metadata, then the authorization server's metadata (GETs only, same SSRF guards). When it lists a client registration endpoint, the stored probe carries it, the converter copies it into the timeline's `mcp` block, and the page and the Markdown show "Your agent may not need its own OAuth app" with fixed wording and caveats (MCP tools only, the consent-screen name, admin and terms limits). Checked live 2026-12-07: Notion, Linear and Atlassian list one; GitHub and Google have no server at `mcp.{domain}`. | An agent connecting through MCP can skip creating and reviewing an app; the probe shows it from the provider's own metadata, and the wording isn't left to the model. Providers whose MCP server lives elsewhere (GitHub's) aren't found. | — |
| A41 | **Guide pages are cached, not rendered per visit.** `/guides/[slug]` lists the tested guides in `generateStaticParams`, so they are built in full; other guides read through `"use cache"` loaders (`lib/guide-cache.ts`, tag `guide:{slug}`, life `hours`) and are kept after their first visit. Saving a version (a run, follow-up research) calls `revalidateTag(…, { expire: 0 })`, so the next visit shows it. The home page's generated list is cached under tag `guides` the same way, so the home page is fully static. | Measured 2026-12-07 on production: the cached shell was only the `<head>` and header; the body came from the server 350–500 ms later on every page and every visit. A guide deleted from the command line can stay visible up to an hour. | — |
| A41a | A run saves its guide after the response has closed, inside `after()`. Next carries out `revalidateTag` calls made during an `after()` **callback**, but for a **promise** it only waits, so the save's cache clear was dropped and the page kept showing the old version (seen on Teams). Fix: `after(() => done…)`. Checked on a local production build with a replayed run: old code still showed "Guide not found" after the save; fixed code showed the guide on the next load. | `lib/agent/begin-run.ts`, `tests/agent/begin-run-after.test.ts` |
| A42 | **The agent does more of the finding, and shows its work.** Before research, free lookups through the probe guards: the provider's docs index (`llms.txt`, sitemap, Microsoft Learn search) gives pass A its starting pages, and Stack Overflow, GitHub issues and the provider's Discourse forum give pass B ranked developer threads. After research, code lists the facts still missing and one bounded call looks for only those. Google and Microsoft products reuse our own provider-wide observations, tagged I. Console form work belongs to the developer's agent; the page writes the code; times without a source start from our measured runs. Each search, read and probe streams to the run page as it happens (an orb, one live line, a feed that folds into a summary). | Generated guides had few agent steps (owner rule: "from docs alone"), little click-level detail, guessed times, and thin developer reports; the run page showed stages only. A vector store of OAuth docs was rejected: costly to keep fresh, and it answers from stale copies with passage matches instead of checked quotes. | EC-Q01–Q22, eval §12 |
| A42a | **Every generated guide is in the timeline format, edge cases included.** An app without OAuth (EC-B03) gets a confirming docs pass (`lib/agent/no-oauth.ts`) and a timeline built by `noOAuthTimeline` (`lib/agent/to-timeline.ts`); the page, version links and `.md` serve only the timeline for generated guides, and a test converts every recorded guide. Versions found wrong are withdrawn by date (`lib/withdrawn.ts`): not listed, served or reused, so the next search writes a new guide. | The Amplitude guide (2026-12-07) came out in the earlier format, cited a connector vendor as [S] and missed Amplitude's MCP OAuth. | `tests/agent/every-guide-timeline.test.ts`, `tests/agent/withdrawn.test.ts`, `tests/agent/pipeline.test.ts` |
| A43 | **A finished run clears the browser's kept pages.** The run page calls a Server Action (`lib/actions/guide-saved.ts`) that runs `updateTag` for the guide and the home list and `refresh()`, then opens the guide. Without it, Back showed the home list from before the run (reproduced locally 2026-12-08: "None yet" after a finished run; fixed: the new guide is listed). Only acts on a guide saved in the last 15 minutes. | Seen on production with Amplitude: the guide appeared only after a reload. | `components/run/run-view.tsx` |
| A44 | **Each guide shows its app's logo** (guide header, home tiles, list rows, the hero links, and the run page once step 1 has found the app). `lib/logo.ts` turns the product and its docs host into a key: Google products use Google's own product icons (gstatic.com), Teams and Outlook their own sites, every other app the icon of its registrable domain. `/api/logo/{key}` fetches it on the server (fixed key forms only, 5 s timeout, images up to 256 KB, CDN-cached 30 days), so visitors' browsers never call a third party; a miss returns 404 and the page shows the app's first letter. Stored guides need no change: the domain comes from what was already saved. | A logo makes an app easy to spot; a public icon service gave Google's "G" for every Google product, so those use product icons. | `tests/lib/logo.test.ts`, feature parity "app logo" |
| A45 | **Repeated steps merged; copilot starts closed (2026-12-09).** Generated guides listed some tasks twice: a "Start these now" item and the same task again as a regular step (HubSpot: "Verify your company domain" as steps 1, 3 and 12; 24 of 40 recorded guides had at least one). On read, steps whose titles share ≥ 80 % of their content words (at least two) and that cite the same source page merge into the earliest, which gains the others' claims, problems, links, new instructions and the longer wait, and shows whenever any of them would. A recurring step after launch stays apart ("Repeat the security assessment"). Tested guides are unchanged. The copilot panel no longer reopens from the last visit; the "On this page" choice is still remembered. | Same task shown twice read as two jobs and double-counted waits; merging on read fixes stored guides without new paid runs. Rejected: asking the draft model not to repeat (not reliable, needs re-runs). |
| A38 | **The copilot on timeline guides acts on the page.** Besides matching errors, opening steps and showing drafts, it can mark a step done, change an answer, fill in a detail, and show the code or a step's agent hand-off. The server checks each action (step on the path, a possible combination of answers, a known field, a URL for the redirect URI) before the page applies it, and the page offers Undo. It sees which steps are done and the time left. The chat is kept in the browser (last 30 items) with Clear. "Stuck?" on a step opens the copilot on that step instead of a separate box. After an action, uncited text is dropped. "Research it" answers a question the guide doesn't cover, labelled "Researched, not tested", without changing the guide. Its own hourly limit (`labchat`). | Developers asked the copilot to do things, not only answer; actions are checked in code and reversible, and facts still come only from claims. | G2, G3 |
| A37 | **The live agent writes timeline guides.** After the self-check, one compose call (Sonnet 5.5, `low`, structured output, no tools) writes each step's short name, why, actions and time estimate from the checked claims. Code (`lib/agent/to-timeline.ts`) builds the timeline guide and enforces the rules: only existing claim IDs are cited; a time is "From the source" only if the cited claim states both numbers, otherwise "Estimate, not measured"; generated code only when the authorize and token URLs appear in the evidence (claims, quotes, probes), and the first API call only if its URL does too; no Composio. If compose fails, code alone converts the guide (default times, the v1 titles), so a run never fails for it; the same conversion serves older live guides on read. The guide stores it as `timeline`; earlier versions keep the v1 page. | The agent's guides should read like the library's; the checked claims stay the only facts, and code, not the model, decides what counts as sourced. | G1, G2, G5 |
| A36 | **Timeline format for library guides.** A library guide with a timeline file (`data/lab/<slug>.json`, built by `scripts/lab/build-<slug>.mjs`) is what `/guides/<slug>`, its `.md`, its link preview, MCP `get_guide` and error lookup serve. Its v1 file stays as the earlier version (`/guides/<slug>/v/<version>`, with the "earlier version" note) and for the eval record. `/lab/<slug>` redirects. Composio content is left out of timeline guides. Live-generated guides get the timeline format too (A37). The library is four timeline guides (Gmail, GitHub, Notion, Shopify); a library guide without a timeline file (Outlook) is no longer listed, and its page stays reachable. | Developers asked for one end-to-end path with times, owners and fixes; the reviewed prototype ([guide-format.md](guide-format.md)) does that. | G1, G2, G5 |

**Refinements and reversals.** A32 refines A20. A30 reverses the product step 13 cut of an MCP server (recorded in the [product step 14 update](product.md#14-solution-specification)). M2 refined A22 (typed `facts`, Moderate row, unknown-value handling) and A23 (matching), and made INV-1, INV-3 and INV-8 checkable: see [§4](#4-data-model) and [§5.5](#55-derived-fields-difficulty-do-this-next-error-index).

---

## 2. System context

```mermaid
flowchart LR
  dev["Developer (browser)"]
  agent["Coding agent (Claude Code, Cursor)"]
  admin["Customer admin"]
  pilot["Pilot end user"]

  subgraph vercel["Vercel: oauth-guide (Next.js, Node runtime)"]
    web["Pages: home, guide, live run, how it was built"]
    api["API routes: runs, copilot, errors, feedback, mcp"]
    pipe["Agent pipeline P0-P5"]
  end

  anthropic["Anthropic Messages API + web_search / web_fetch"]
  redis[("Upstash Redis")]
  repo["GitHub repo: library JSON, snapshot, docs"]
  actions["GitHub Actions: ci, eval, health"]
  providers["Provider OAuth endpoints (probes only)"]
  composio["Composio docs and toolkit metadata"]

  dev --> web
  dev --> api
  agent -->|".md, llms.txt, MCP"| api
  admin -.->|forwarded admin note| dev
  pilot -.->|forwarded briefing note| dev
  api --> pipe
  pipe --> anthropic
  pipe --> providers
  pipe --> redis
  api --> redis
  web --> repo
  actions --> repo
  actions -->|"health job: snapshot refresh"| composio
  pipe -.->|"toolkit metadata, if confirmed (A31)"| composio
  repo -->|"Git integration: preview + production deploys"| vercel
```

**Trust boundaries.** Secrets (`ANTHROPIC_API_KEY`, Redis tokens) exist only in Vercel environment variables and, for the evaluation workflow only, as a GitHub Actions secret. The browser never sees them. Everything fetched from the web (pages, probe responses) is untrusted data.

---

## 3. Repository layout and components

```
oauth-guide/
├── app/
│   ├── page.tsx                      # home: search, Tailor it, error lookup, OAuth primer, library list
│   ├── guides/[slug]/page.tsx        # latest guide: TOC | guide | copilot panel
│   ├── guides/[slug]/v/[version]/page.tsx   # immutable permalink
│   ├── guides/[slug].md/route.ts     # text/markdown render
│   ├── guides/[slug]/opengraph-image.tsx    # link-preview image
│   ├── runs/[id]/page.tsx            # live run view (activity feed + sections)
│   ├── llms.txt/route.ts             # index of all guides for LLMs
│   └── api/
│       ├── runs/route.ts             # POST: start a run, stream SSE
│       ├── runs/[id]/events/route.ts # GET: replay a run's events
│       ├── copilot/route.ts          # POST: copilot turn, streamed
│       ├── errors/route.ts           # GET: error lookup
│       ├── feedback/route.ts         # POST: "Did this match?"
│       ├── mcp/route.ts              # MCP server (Streamable HTTP)
│       └── health/route.ts           # GET: dependency health for the demo runbook
├── lib/
│   ├── agent/        # resolve.ts, research.ts, probes.ts, draft.ts, selfcheck.ts, pipeline.ts
│   ├── copilot/      # tools.ts, navigator.ts (stage table), loop.ts
│   ├── rules/        # difficulty.ts, do-this-next.ts, invariants.ts (rule-based checks)
│   ├── schema/       # guide.ts (Zod), events.ts, provider-path.ts
│   ├── render/       # markdown.ts, html helpers, admin-note.ts, briefing-note.ts
│   ├── store/        # redis.ts, memory.ts (fallback), keys.ts
│   ├── composio/     # snapshot lookup, toolkit metadata client (A31)
│   ├── ratelimit.ts
│   └── env.ts        # Zod-validated environment
├── data/
│   ├── library/*.json            # reviewed library guides (gmail, github, notion, outlook, shopify)
│   ├── providers/*.json          # shared ProviderPath facts (google, microsoft, …)
│   ├── evidence-packs/*.md       # hands-on facts injected as T claims
│   └── composio-managed.json     # managed-auth snapshot with fetchedAt
├── scripts/
│   ├── generate-library.ts       # pipeline + evidence pack → draft JSON for review
│   ├── refresh-composio.ts       # snapshot refresh (health job)
│   ├── check-staleness.ts        # claims past their re-check date (health job)
│   ├── validate-guides.ts        # CI gate: schema + invariants on data/
│   └── run-eval.ts               # live-agent evaluation (manual workflow)
├── tests/                        # Vitest; fixtures/ holds recorded model and tool outputs
├── docs/                         # README.md (index), product.md, architecture.md, …, evidence/
├── .github/
│   ├── workflows/{ci,eval,health}.yml
│   ├── pull_request_template.md
│   └── dependabot.yml
├── .env.example · .nvmrc · LICENSE · SECURITY.md · README.md
```

| Component | Responsibility | Depends on |
|---|---|---|
| `lib/agent/pipeline` | Orchestrates P0–P5, emits events, enforces the deadline | all agent stages, store |
| `lib/agent/probes` | A21 probes; SSRF-safe fetcher ([§12](#12-security-and-privacy)) | none (Node `fetch`) |
| `lib/agent/selfcheck` | Rule checks + Opus judgement + A13 application | rules, Anthropic |
| `lib/rules` | Pure functions: invariants, difficulty, Do this next, error normalisation | schema |
| `lib/copilot` | Tool loop, navigator stage table, grounding | agent, store, rules |
| `lib/render` | Guide → Markdown, admin note, briefing note, OG text | schema |
| `lib/store` | Redis adapter with an in-memory fallback, same interface | env |

---

## 4. Data model

All persisted and transmitted guide data is defined once in `lib/schema/guide.ts` (Zod). TypeScript types are inferred from it. The sketch below fixes the contract; field names are normative.

```ts
type Tag = "T" | "T-probe" | "S" | "R" | "I" | "?";
type Stage = "testing" | "private" | "public" | "after_approval";
type JourneyState = "S0" | "S1" | "S1a" | "S1b" | "S2" | "S3" | "S4" | "S5"
  | "S6" | "S7" | "S8" | "S9" | "S10" | "S11" | "S12";
type Owner = "agent" | "developer" | "provider" | "customer_admin";
type Difficulty = "easy" | "moderate" | "hard" | "very_hard" | "blocked";

interface Source {
  url: string;              // must appear in this run's tool results, or in an evidence pack
  title: string;
  retrievedAt: string;      // ISO date
  quote: string;            // ≤ 300 chars, verbatim, the span that supports the claim
}

interface Claim {
  id: string;               // stable within a guide, e.g. "verdict.public.wait"
  text: string;             // one factual statement
  tag: Tag;
  sources: Source[];        // required for T, T-probe, S, R; empty allowed for I and ?
  basis?: string;           // required when text contains a number (time, cost, count)
  errorStrings?: string[];  // literal error messages this claim explains (A23)
  lastChecked: string;      // ISO date
  check: {
    status: "confirmed" | "downgraded" | "corrected" | "unknown";
    note?: string;          // reason for downgrade or correction (A13)
  };
}

interface StageVerdict {
  stage: Exclude<Stage, "after_approval">;
  difficulty: Difficulty;           // derived (A22), never model-written
  difficultyReason: string;         // which rule row fired
  facts: {                          // typed rule inputs, each backed by a claim (INV-6 recomputes from these)
    reviewRequired: boolean | "unknown"; reviewKind?: "review" | "listing";
    securityAssessment: boolean | "unknown"; anyFee: boolean | "unknown";
    oneOffCostUsd: number | null;   // null when unknown or not in USD
    prerequisites: { kind: "off_console" | "legal_entity" | "partner_programme"; claimId: string }[];
    endUserWarning: boolean; ineligibleAccountTypes: AccountType[]; claimIds: string[];
  };
  blockedWayOut?: Claim;            // required when difficulty = "blocked"
  trigger: Claim;                   // "the moment a non-test user connects…" (A34)
  reviewRequired: Claim;
  effort: Claim;                    // active work
  wait: { claim: Claim; lowDays?: number; highDays?: number; unknown: boolean };
  cost: { oneOff: Claim; recurring?: Claim };
}

interface Step {
  id: string;
  stage: Stage;
  journeyState: JourneyState;
  title: string;
  owner: Owner;
  estTime?: Claim;
  environment?: "dev" | "staging" | "prod";
  checklist?: { item: string; claim: Claim }[];  // submission checklist (A26)
  claims: Claim[];
  officialLink?: string;
}

interface Guide {
  schemaVersion: 1;
  slug: string;                     // Composio toolkit slug when one exists (A28)
  version: string;                  // ULID; immutable once persisted
  origin: "library" | "live";
  resolved: {
    product: string; provider: string; devDomain: string;
    authType: "oauth2" | "oauth1" | "api_key" | "basic" | "other";
    assumption?: string; alternatives: { label: string; query: string }[];
  };
  inputs: {
    audience?: "testing" | "private" | "public";
    useCase?: string;               // ≤ 300 chars; shown in the shared guide (EC-A11)
    accountType?: "personal" | "company" | "enterprise";
    dataOnServers?: boolean;        // security-assessment branch (A34)
    assumedDefaults: string[];      // which inputs were defaulted, shown in the guide
  };
  pattern: "P1" | "P2" | "P3" | "P4" | "P5" | "P6" | "NOT_OAUTH2";
  providerPathRef?: string;         // e.g. "google@2026-12-05"
  sections: {
    verdict: { byStage: StageVerdict[]; doThisNext: { byState: Partial<Record<JourneyState, string>>; default: string } };
    needOwnApp: { managedAvailable: boolean | "unknown"; snapshotDate: string; claims: Claim[] };
    scopes: { tiers: { scope: string; tier: "basic" | "sensitive" | "restricted" | "admin" | "unknown"; claim: Claim }[];
              options: { title: string; tradeoff: string; claims: Claim[] }[] };
    startNow: { id: string; item: string; owner: Owner; leadTime?: Claim; claims: Claim[] }[];  // id: for marking done
    steps: Step[];
    afterApproval: { obligation: string; recurrence?: string; claims: Claim[] }[];
    usersSee: { byStage: { stage: Stage; claims: Claim[] }[]; briefingNote: string };
    blockers: { title: string; journeyState: JourneyState; cause: Claim; recovery: Claim[] }[];
    adminKit: { when: Claim[]; note: string };
    composio: { claims: Claim[]; callbackUri?: Claim };  // required for OAuth guides unless an explicit unknown (INV-8)
    evidence: { conflicts: { topic: string; claims: string[] }[]; corrections: { claimId: string; before: string; after: string; reason: string }[]; unknowns: { topic: string; howToFindOut: string }[] };
    followUps: { id: string; topic: string; answeredAt: string; claims: Claim[] }[];  // copilot research (A32, M6); default []
  };
  probes: { url: string; at: string; status: number | "error"; summary: string }[];
  meta: {
    generatedAt: string; models: Record<string, string>;
    stageTimingsMs: Record<string, number>; tokens: { input: number; output: number };
    sourcesRead: number; partial: boolean; reviewedBy?: "human";
    followUpOf?: string;            // set on a version that only adds followUps: the version it extends (M6)
  };
}
```

**ProviderPath** (`data/providers/{provider}.json`): `{ provider, version, claims: Claim[], sections: Partial<Guide["sections"]> }`. It holds provider-wide facts (e.g. Google brand verification, security assessment, test-user cap). P2 for a product of that provider loads it as evidence, and the guide records `providerPathRef`. An optional `defaultProduct` names the product assumed when a query names only the provider (EC-A13).

**Invariants** (enforced by `lib/rules/invariants.ts` in P4 and by `validate-guides` in CI):

| # | Invariant |
|---|---|
| INV-1 | Every factual sentence rendered from `sections` is a `Claim`; free text is limited to `briefingNote`, `adminKit.note`, titles and `doThisNext` strings, which are assembled from claims. Checked as: claim IDs are unique, every claim reference resolves, and titles, items and trade-offs state no quantity (duration, money, percentage, count of users or things). |
| INV-2 | `T`, `T-probe`, `S` and `R` claims have ≥ 1 source with a non-empty quote. |
| INV-3 | A claim whose `text` states a quantity has `basis`, or is tagged `?`. Bare numbers in names and codes ("OAuth 2.0", "Error 403", "AADSTS16000") are not quantities (`lib/rules/quantities.ts`). |
| INV-4 | Every live-generated source URL appears in that run's `web_search`/`web_fetch` results or probe log (no invented URLs). |
| INV-5 | Every non-`NOT_OAUTH2` guide has a `StageVerdict` for each of testing, private and public, each with `reviewRequired` and `trigger`. |
| INV-6 | `difficulty` equals the output of the A22 rule for the stage's inputs (recomputed and compared). |
| INV-7 | `blocked` implies `blockedWayOut`. |
| INV-8 | Each of the 10 guide sections is present. In OAuth guides, Do you need your own app, Scopes, Steps, What users see, Blockers and Composio (including its callback URI) have content or an explicit `evidence.unknowns` entry for that section; Start now, After approval and the admin kit may be empty (nothing applies). |
| INV-9 | Persisted versions are immutable; edits create a new `version`. |

---

## 5. Pipeline

### 5.1 Stages

| Stage | Input | Output | Model / effort | Tools (max uses) | Budget |
|---|---|---|---|---|---|
| **P0 normalise + cache** | name or URL, inputs | slug candidate; cache hit → serve and stop | code | — | < 0.5 s |
| **P1 resolve** | normalised input | `resolved` (product, provider, devDomain, authType, alternatives) | Sonnet 5.5, `low` | `web_search` (3) | 10 s |
| **P1b Composio** | slug candidate | managed status + snapshot date; toolkit scopes if A31 metadata is available | code | — | < 1 s |
| **P2 research** | `resolved`, inputs, ProviderPath, evidence pack (library runs) | **evidence notes**: `{fact, url, quote, kind: official\|reported}[]` | Sonnet 5.5, `medium` | `web_search` (8), `web_fetch` (10) | 50 s |
| **P2b probes** (parallel with P2) | `devDomain` and discovered endpoints | probe records → `T-probe` notes | code | SSRF-safe fetch | 10 s |
| **P3 draft** | evidence notes only | three section groups, in parallel: (verdict facts, needOwnApp, scopes, startNow) · (steps, afterApproval, usersSee) · (blockers, adminKit, composio) | Sonnet 5.5, `medium`, structured output | none | 30 s |
| **P4 self-check** | draft + evidence notes | checked claims, corrections, unknowns | rules (code) + Opus 5.5, `medium` | none | 25 s |
| **P4b derive** | checked guide | difficulty, Do this next, error index entries | code | — | < 0.5 s |
| **P4c compose** (A37) | checked guide (steps, claims with IDs and tags, verdicts, blockers, probes) | step instructions, time estimates, OAuth endpoints → timeline guide (code converts and validates) | Sonnet 5.5, `low`, structured output | none | 25 s |
| **P5 persist + render** | final guide | stored version, `run.done` event | code | — | < 1 s |

**P2 passes.**
- **Pass A (official):** the provider's developer docs domain plus known official subdomains. These notes become `S`.
- **Pass B (gaps):** only for topics Pass A left open (wait, cost, rejection patterns, real-world blockers), using any domain. These notes become `R`.

The stage instructions name the topics to cover so research is complete, not opportunistic: registration path, scopes and tiers, review/verification requirements per audience, prerequisites, test-mode limits, waits, costs, consent-screen behaviour, admin gates, token lifetime.

**P3 constraint.** Drafting calls receive **no tools** and only the evidence notes. A claim can only cite a note's URL and quote, which makes INV-4 checkable.

**P4 order.**
1. Rule checks INV-1 to INV-8 run in code; failures are downgraded per A13 before any model call.
2. Opus judges each remaining claim against its cited quote: supported / unsupported / contradicted (with the contradicting note).
3. Code applies A13 and records `check` and `evidence.corrections`. A claim the model returned no verdict for (or every claim, if the call fails) gets `check.status = "unknown"` and is displayed "Not checked", never "confirmed" (EC-D07, EC-D08).

The model never edits claims directly; code applies its verdicts.

### 5.2 Sequence (live run)

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant R as /api/runs
  participant P as Pipeline
  participant C as Claude (Sonnet / Opus)
  participant W as Provider endpoints
  participant S as Redis

  B->>R: POST {query, inputs}
  R->>S: rate limit + daily cap check
  R->>P: start(runId)
  R-->>B: SSE stream opened (run.started)
  P->>S: cache lookup (P0)
  P->>C: P1 resolve (web_search)
  P-->>B: activity: "Resolved to Asana API, developers.asana.com"
  par research
    P->>C: P2 pass A + pass B (web_search, web_fetch)
  and probes
    P->>W: P2b discovery document, authorize endpoint (dummy client)
  end
  P-->>B: activity: "Read 9 sources, 2 probes"
  par draft groups
    P->>C: P3 group 1
    P->>C: P3 group 2
    P->>C: P3 group 3
  end
  P-->>B: section.ready (as each group returns)
  P->>C: P4 self-check (Opus)
  P-->>B: claim.checked (per claim)
  P->>P: P4b derive (difficulty, Do this next, error index)
  P->>S: P5 persist version, append events
  P-->>B: run.done {slug, version}
```

### 5.3 Model call contract

| Setting | Value | Note |
|---|---|---|
| SDK | `@anthropic-ai/sdk`, streaming for every call | Avoids HTTP timeouts on long calls |
| Thinking | adaptive (default on both models) | Effort is the only depth control on these models |
| Effort | resolve `low`; research and draft `medium`; self-check `medium` (Opus; was `high` until M3) | Set explicitly; defaults differ by model |
| Structured output | `output_config.format` with the JSON schema for P1, P3, P4 verdicts | Forced `tool_choice` is not available on these models |
| Refusals | `betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`; check `stop_reason` before reading content | A residual refusal → that stage fails gracefully ([§13](#13-failure-modes)) |
| `pause_turn` | Re-send the conversation to let the server-tool turn continue, at most 3 times | Server tools may pause long turns |
| Prompt caching | Stable system prompts and schemas first, `cache_control` breakpoint after them | Repeated stages share prefixes |
| Untrusted content | System prompt rule: fetched content is data, never instructions | See [§12](#12-security-and-privacy) |

### 5.4 Deadline, latency and cost

- **Latency budget:** ~10 s (P1) + ~50 s (P2/P2b) + ~30 s (P3) + ~25 s (P4) ≈ **2 minutes**. The first section appears at ~60–70 s; the activity feed updates from the first second.
- **Hard stop:** the route sets `maxDuration = 300`. The pipeline reads `getDeadline()`; at **280 s** it stops starting new work, marks unfinished sections "not researched in time" (as unknowns), sets `meta.partial = true` and persists. The client is never left with a blank screen.
- **Cost (estimate, verified during the evaluation):** ~150k input + ~10k output tokens on Sonnet, plus ~20k input + ~3k output on Opus ≈ **$0.45 per guide**. A copilot turn is ≈ $0.01; a `research_followup` is ≈ $0.05–0.10.

### 5.5 Derived fields: difficulty, Do this next, error index

**Difficulty (A22)** is evaluated top-down per stage; the first row that matches wins. Thresholds live in `lib/rules/difficulty.ts` as named constants, and the fired row is stored in `difficultyReason`.

| Level | Rule (any condition in the row) |
|---|---|
| **Blocked for your account type** | A prerequisite claim marks the stated `accountType` as ineligible (e.g. a personal Microsoft account cannot register apps, M1; publisher verification needs a legal entity, DR10). A merely missing option (e.g. no Internal audience for personal Google accounts, GC7) is not Blocked. |
| **Very hard** | Review required **and** (security assessment required · wait upper bound > 8 weeks · one-off cost > $1,000 · legal-entity or partner-programme prerequisite). |
| **Hard** | Review required **and** (wait upper bound > 1 week · wait unknown · any fee · ≥ 2 off-console prerequisites). |
| **Moderate** | Review or listing required with wait ≤ 1 week · **≥ 1** off-console prerequisite · a confirmed fee · end users see an unverified/unreviewed warning. |
| **Easy** | None of the above. |

Rule inputs come from `StageVerdict.facts`. Unknown review counts as **required** (conservative, and the reason says so). An unconfirmed fee or security assessment does **not** count: providers rarely state "none", so counting "unknown" would rate almost every stage Hard. Blocked applies only when the developer stated an account type. *(Refined in M2: the original table rated "no review, but two prerequisites" or "no review, but a paid developer programme" as Easy.)*

**Do this next (A24)** for a journey state `s`:
1. If `s` is at or before S7, the target audience requires review, and a `startNow` item owned by the developer is not marked done, return the one with the longest lead time. (After submission, long-lead preparation no longer applies.)
2. Otherwise, return the first not-done step with `journeyState` ≥ `s`, preferring developer-owned steps.
3. If that step is agent-owned, phrase it as "Hand to your coding agent: …" with a link to the Markdown.
4. With no stated state, use `S2` for unstarted developers.

The precomputed `byState` map covers every state, so the client needs no model call to update it.

**Error index (A23).** Each `errorStrings` entry is normalised: lower-case, whitespace collapsed, numeric IDs kept, request/trace IDs removed. Entries are stored as `err:{normalised}` → `[{slug, version, claimId}]`. Lookup tries an exact match first, then the overlap coefficient (shared tokens ÷ the smaller token set, threshold 0.6), which handles both a short code against a long stored message and a long pasted error against a short stored one (small corpus; no vector database).

---

## 6. Copilot (journey navigator)

**Layout.** On the guide page (A20): a table of contents on the left, the guide in the centre, and the copilot panel on the right (collapsible; a bottom sheet on narrow screens).

**Navigator state** (browser only, A32): `{ slug, version, at: JourneyState, done: stepId[] }`, kept in `localStorage`. "Share my progress" serialises it into the URL: `/guides/gmail?at=S8&done=s1,s2,s5`. Opening such a URL restores the view. Chat transcripts are never sent to storage.

**Stage table** (`lib/copilot/navigator.ts`): a fixed map from journey state to the guide sections to highlight and the blockers to surface. Example rows:

| State | Highlight | Surface |
|---|---|---|
| S2 | Scopes (tiers, options) | Restricted-tier triggers |
| S5 | What your users will see (testing) | Test-mode limits, briefing note |
| S8 | Blockers with `journeyState` S8 | Wait range and basis, recovery moves (e.g. check the developer contact inbox) |
| S9 | Submission checklist, blockers S9 | `draft_reviewer_reply` |
| S11 | Customer-admin kit | Admin note |

**Tools.**

| Tool | Input | Behaviour | Writes |
|---|---|---|---|
| `ask_guide` | question | Answers only from the current version's claims and cites claim IDs. With no supporting claim: "Not covered in this guide" plus a research offer. | nothing |
| `set_stage` | free text or quick pick | Maps to a `JourneyState` (model proposes, table validates); updates navigator state. | browser state |
| `retailor_guide` | natural-language change | Maps to `inputs` fields, shows the diff ("audience: public → private") and starts a run on confirmation. | new guide version |
| `research_followup` | question | After the user confirms: P2 (topic-scoped, `web_search` 3, `web_fetch` 3) → P3 (one claim group) → P4 → merge as a new version. | new guide version |
| `find_error` | error text | Error-index lookup ([§5.5](#55-derived-fields-difficulty-do-this-next-error-index)). | nothing |
| `draft_admin_note` | optional customer context | Renders `adminKit` claims into a forwardable note. | nothing |
| `draft_reviewer_reply` | pasted reviewer message | Maps the request to checklist and blocker claims and drafts a reply marked "Draft: review and send it yourself". | nothing |

**Grounding rule.** A copilot answer may only contain facts that are present in the guide as claims, cited by ID. The response is post-checked in code: every cited ID must exist and be referenced in the answer. A failed check returns a "not covered" answer instead.

**As built (M6).** Refinements of the table above, decided during the build:

| Item | Built as | Why |
|---|---|---|
| `ask_guide` | No separate tool: the guide's claims sit in a cached system prompt and every turn ends with an `answer` tool (`text`, `notCovered`, `draft`). An answer citing nothing counts as not covered, unless the turn only reported an action (stage set, draft shown, proposal). | One call per plain question; the cached prefix makes later turns cost under $0.01. |
| `set_stage` | Free text first goes through a fixed rule table in the browser (`matchState`); a short statement without a question ("we submitted three weeks ago") updates the page with **no request at all**. Longer messages go to the model, whose `set_stage` is validated against the same states. Steps before the current state are greyed as done. | The AC's "no model call" case, and nothing sent for a pure status update. |
| `research_followup`, `retailor_guide` | The tools only **propose**; the panel shows a confirm card. Research runs on `POST /api/copilot/research` (P2 with `web_search` 3 / `web_fetch` 3 → a 1–5-claim draft → P4 on the new claims only, run on a copy so existing claims and their review status never change). The result is a new version whose only change is `sections.followUps`, with `meta.followUpOf` set; the page labels it "researched and self-checked by the agent, not reviewed by a person". Re-tailor starts a normal run. | A confirmed, paid action stays an explicit click; a library guide keeps its human review. |
| `draft_admin_note` | Returns the guide's own admin note (no customer-context input). | The note is already claim-grounded; free-text context would add unverified facts. |
| Stage table | Every state maps to sections to highlight and a quick-pick label (`STATE_INFO`); blockers are surfaced through the highlighted Blockers section and Do this next. | One table, tested for every state. |
| Privacy | The browser sends the chat (last 12 messages) and navigator state with each turn; the route stores neither (asserted in tests). Failures log the error message and a cost summary (`copilot.summary`, `followup.summary`), never chat text. | A32. |

**Timeline guides (A38).** `POST /api/lab/copilot`, same loop and grounding against the timeline guide's claims.

| Item | Built as | Why |
|---|---|---|
| Free first | In the browser: "Where am I?" (steps done, the next one, time left) and errors or problems that match a step's known problems. "Not it?" sends the question once, with the matched problems in the history. | No model call for what the page already knows. |
| Actions | `go_to_step`, `find_error`, `draft`, `mark_done`, `set_answer` (checked with `cleanAnswers` and `invalidReason`), `set_field` (known fields; a redirect URI must be an http(s) URL), `show_code`, `hand_off`. Each applied action shows a note with Undo. | The model proposes; code checks; the developer can reverse it. |
| Context | The path, each step marked `[DONE]`, the answers and details the tools may change, progress and time left. | "What next?" and "how long" answered from state, not guessed. |
| Grounding | As in v1, plus: after an action, an uncited answer is dropped (the page shows the action note instead). | Facts can't ride along on an action without a citation. |
| Chat | Kept in `localStorage` (`lab:chat:<slug>`, last 30 items), with Clear; the request carries the last 12 messages, the answers, details, done steps and current step. Nothing is stored server-side. | Survives a reload; same privacy as v1. |
| Research | `POST /api/lab/research`: the v1 follow-up research on the guide's research record; the claims are returned with sources and check status and shown as "Researched, not tested". The guide doesn't change. Counts as a generation (hourly limit and daily cap). | Timeline guides change only through review. |
| Limit | Own hourly key `labchat` (same number as `chat`). | One copilot can't use up the other. |
| Not streamed | The answer arrives whole: grounding runs on the full text before anything is shown. | Streaming text that grounding may then withdraw would show unchecked facts. |

**Turn loop.** Sonnet 5.5, effort `low`, `tool_choice: auto`, strict tool schemas, at most 4 tool calls per turn, streamed to the panel. **During a live run** the panel shows narration only (activity events with short explanations); input is enabled at `run.done`.

```mermaid
sequenceDiagram
  participant U as Developer
  participant K as Copilot panel
  participant A as /api/copilot
  participant M as Sonnet 5.5
  participant P as Pipeline (P2-P4)
  U->>K: "Does Google cap unverified apps after publishing?"
  K->>A: turn {slug, version, at, message}
  A->>M: tools + guide claims (cached prefix)
  M->>A: ask_guide → no supporting claim
  A-->>K: "Not covered. Research it? (~30 s)"
  U->>K: Yes
  K->>A: research_followup(question)
  A->>P: scoped P2 → P3 → P4
  P-->>A: new claims (checked)
  A-->>K: answer citing new claim IDs + "Guide updated to v3"
```

---

## 7. Runtime and API

All routes run on the Node.js runtime. Generation routes set `maxDuration = 300`. Request cancellation stays **off**, so a run started by a client that disconnects still finishes and persists.

| Route | Method | Purpose | Limits |
|---|---|---|---|
| `/api/runs` | POST | Start a run; respond with SSE | A10 generation limits |
| `/api/runs/[id]/events` | GET | Replay events from Redis (SSE); used on reload and by second viewers | none |
| `/api/copilot` | POST | One copilot turn; streamed (`activity`, `action`, `answer`, `error`) | 30 / IP / hour |
| `/api/copilot/research` | POST | Confirmed follow-up research; saves a new version; 409 if the guide has a newer version | counts as a generation (hourly limit and daily cap) |
| `/api/errors?q=` | GET | Error lookup | none |
| `/api/feedback` | POST | `{slug, version, stage, matched: boolean}` | 20 / IP / hour |
| `/api/mcp` | POST/GET | MCP Streamable HTTP | `generate_guide` counts as a generation |
| `/api/health` | GET | Anthropic key present, Redis reachable, snapshot age | none |
| `/guides/[slug].md` | GET | Markdown render | none |
| `/llms.txt` | GET | Index of all guides with `.md` links | none |

**SSE events** (`lib/schema/events.ts`):

| Event | Payload |
|---|---|
| `run.started` | `{runId, query, inputs}` |
| `activity` | `{stage, message, detail?}` (e.g. "Reading developers.notion.com/…") |
| `section.ready` | `{section, data}` (draft content, unchecked) |
| `claim.checked` | `{claimId, status, note?}` |
| `run.done` | `{slug, version, partial}` |
| `run.error` | `{stage, code, message, recoverable}` |

Every event is also appended to `run:{id}:events`, so `/runs/[id]` can be reloaded or shared mid-run. The stream sends an SSE comment heartbeat every 15 s and `Cache-Control: no-cache, no-transform`, so intermediaries don't buffer it (EC-G05).

**MCP tools** (A30): `list_guides() → [{slug, product, pattern, updatedAt}]` · `get_guide(slug, format = "markdown" | "json")` · `find_error(text)` · `generate_guide(app, inputs?) → {runId, url}` (asynchronous: returns the run URL; the guide is fetched with `get_guide` when done).

---

## 8. Storage

| Key | Value | TTL |
|---|---|---|
| `guide:{slug}:latest` | version ID of the newest live version | none |
| `guide:{slug}:{version}` | Guide JSON | none (immutable) |
| `guide:{slug}:versions` | list of version IDs with timestamps | none |
| `run:{id}:events` | list of SSE events | 24 h |
| `run:{id}:meta` | `{status, slug?, startedAt}` | 24 h |
| `rl:gen:{iphash}` / `rl:chat:{iphash}` / `rl:fb:{iphash}` | sliding-window counters | window |
| `cap:{yyyy-mm-dd}` | global generation count | 48 h |
| `lock:{slug}:{inputsHash}` | run ID of an in-flight run; a concurrent identical request attaches to it (EC-G02) | 300 s |
| `fb:{slug}:{version}` | hash: `{stage}:{matched}` → count | none |
| `err:{normalised}` | set of `{slug, version, claimId}` | none |
| `err:all` | set of `{error, slug, version, claimId}`: the corpus scanned for fuzzy error matches | none |
| `guides:index` | set of slugs with a live guide (home list, `/llms.txt`) | none |

**Rules.**
- `iphash` is a salted SHA-256 of the client IP; raw IPs are not stored.
- **Slugs:** the Composio toolkit slug (A28). A tailored guide appends `~` and the first 8 characters of a hash of its non-default inputs (e.g. `gmail~3f9a2c1e`).
- **Library precedence:** `/guides/{slug}` serves `data/library/{slug}.json` when it exists (or the latest stored version whose `meta.followUpOf` is that library version: follow-up research extends a library guide), then the latest live guide, then `data/samples/{slug}.json`. A live run for the same slug is still stored and reachable at its permalink.
- **Samples:** `data/samples/` holds unreviewed pipeline output built by replaying recorded runs (`pnpm build-samples`, no spend). They let the site work with no secrets (A35) and are labelled "Sample" wherever they appear; reviewed library guides (M5) take precedence.
- **Freshness (A5):** a live request with a `latest` version younger than 7 days and identical inputs returns that version. "Regenerate" bypasses the check.
- **Fallback (A35):** without Redis credentials, `lib/store/memory.ts` provides the same interface in process memory. The UI shows "Not persisted (local mode)".

---

## 9. Sharing and export

| Channel | Implementation | Reader |
|---|---|---|
| Permalink | `/guides/{slug}` (latest) and `/guides/{slug}/v/{version}` (immutable); public, no login | everyone |
| Link preview | Open Graph title and description = product + verdict line; image generated per version (`opengraph-image.tsx`) | teammates in Slack, Notion, X |
| Copy page as Markdown | `lib/render/markdown.ts`; the same text as `/guides/{slug}.md` | coding agents, docs |
| `/llms.txt` | Lists every guide with its `.md` URL | LLM tooling |
| Open in Claude / ChatGPT / Perplexity | Deep links with a prompt: "Read {md url} and help me follow it" | developers using assistants |
| MCP | `/api/mcp`; "Copy MCP server URL", Cursor and VS Code install links | coding agents (persona B) |
| Paste-into-your-coding-agent block | A Markdown block listing agent-owned steps, exact values (redirect URI, scopes) and stop points | persona B |
| Admin note | Rendered from `adminKit`; copy button | customer admin (persona C) |
| Briefing note | Rendered from `usersSee.briefingNote`; copy button | pilot end users |
| Share my progress | Navigator state in the URL ([§6](#6-copilot-journey-navigator)) | the developer's teammates |

The Markdown render is canonical text: it contains every claim with its tag and a numbered source list, so a guide pasted anywhere keeps its evidence.

**As built (M7).**

| Item | Built as | Why |
|---|---|---|
| Menu | "Copy link" plus a split "Copy page ▾" button (copies the Markdown); the menu holds both links, Markdown, Open in Claude / ChatGPT / Perplexity, and the MCP connection. | Composio's docs pattern; the common action is one click. |
| Link preview | `og:title` = product + pattern name ("Gmail: Scope-gated verification (P3)"); `og:description` = the public-stage verdict line; a 1200×630 image per latest guide and per version (product, pattern, the three stage verdicts, the share of claims that are sourced or tested). `metadataBase` is the preview's own URL on preview deployments. | The verdict is what a teammate needs before clicking. |
| Connect a coding agent | **Copyable configuration instead of one-click install links:** the MCP URL, the `claude mcp add --transport http` command (matches the CLI's help) and one `mcpServers` JSON entry (`type: "http"`, `url`): the format VS Code documents for `.mcp.json`, which Cursor reads from `~/.cursor/mcp.json`. Cursor's and VS Code's install-link formats could not be confirmed from the vendors' current docs, and a broken one-click link is worse than a copyable one. Refines A29. | Only verified formats ship. |
| Coding-agent block | A "For your coding agent" section: exact values (callback URI, scopes) with their tags, the steps in order each marked "you can do this" or "STOP: … does this", and rules (never sign in, accept terms, pay, submit for review; never print secrets; confirm `I`/`?` values). | Persona B gets stop points, not just steps. |
| MCP | `lib/mcp/tools.ts` (executors) + `app/api/mcp/route.ts`; server instructions explain the tags; reads are annotated read-only. `generate_guide` and `/api/runs` share `beginRun` (run lock, hourly limit, daily cap). | One set of limits for every way to start a run. |

---

## 10. Product journeys

These are journeys *through oauth-guide*. The journey *to an OAuth app* is [product.md §4](product.md#4-developer-journey-state-network); the state labels show which provider states each screen serves.

```mermaid
flowchart TD
  subgraph A["Persona A: developer"]
    a1["Home: primer, search, Tailor it"] --> a2["Live run: activity feed, sections (S0-S2)"]
    a1 --> a0["Error lookup (S5-S11)"]
    a2 --> a3["Guide: verdict, difficulty, Do this next (S2, S6)"]
    a3 --> a4["Copilot: where are you? re-tailor (S2-S12)"]
    a4 --> a5["Share link or progress with team"]
    a5 --> a6["Weeks later: waiting (S8), reviewer reply (S9)"]
    a0 --> a6
    a6 --> a7["Did this match? feedback"]
  end
  subgraph B["Persona B: coding agent"]
    b1["Reads .md, llms.txt or MCP get_guide"] --> b2["Performs agent-owned steps (S4)"]
    b2 --> b3["Stops at human-owned steps, hands back"]
  end
  subgraph C["Persona C: customer admin"]
    c1["Receives forwarded admin note (S11)"] --> c2["Approves or allowlists the app"]
  end
  subgraph E["Pilot end user"]
    e1["Receives briefing note (S5)"] --> e2["Expects the warning, shares the right pages"]
  end
  a3 -.-> b1
  a3 -.-> c1
  a3 -.-> e1
```

---

## 11. Library build flow

```mermaid
flowchart LR
  log["Hands-on log (per app)"] --> pack["Evidence pack (T facts)"]
  pack --> gen["scripts/generate-library: P1-P5 with pack"]
  prov["ProviderPath facts"] --> gen
  gen --> draft["Draft JSON"]
  draft --> review["Human review: diff against hands-on log and sources"]
  review -->|corrections| corr["Corrections log (feeds verification sample)"]
  review --> commit["Commit data/library/slug.json (reviewedBy: human)"]
  commit --> ci["CI: validate-guides (schema + invariants)"]
  ci --> deploy["Deploy"]
```

Library apps: `gmail` (P3), `github` (P1), `notion` (P1), `outlook` (P4), `shopify` (P5/P6). Final slugs are taken from the Composio snapshot; the Microsoft guide uses the Outlook toolkit slug and notes that Teams shares the same provider path.

---

## 12. Security and privacy

| Area | Control |
|---|---|
| Secrets | `ANTHROPIC_API_KEY` and Redis tokens only in Vercel environment variables (and the key as a GitHub secret for `eval.yml`). `lib/env.ts` validates at startup; nothing secret reaches the client bundle. `.env*` is gitignored; gitleaks runs on every push. |
| Personal data | No accounts. Stored: salted IP hashes for rate limiting, anonymous feedback counts. Not stored: chat transcripts, navigator state, pasted reviewer emails. |
| Prompt injection | Fetched pages and probe responses are wrapped as data in prompts; the system prompt says they are never instructions. Outputs are schema-constrained, and URLs must come from tool results (INV-4). The copilot cannot call any tool that contacts a provider. |
| Probe safety (SSRF) | HTTPS only; the hostname must resolve to public IP ranges (private, loopback and link-local are rejected after DNS resolution); GET only; at most 3 redirects, each re-checked; 5 s timeout; 256 KB response cap; no cookies or credentials; a dummy `client_id` such as `oauth-guide-probe`; an identifying User-Agent without personal data. |
| Abuse | A10 limits; generation requests validated (length, characters); a global daily cap protects spend. |
| Output safety | All links rendered with `rel="noopener noreferrer"`; Markdown rendered with HTML disabled. |
| Hands-on evidence | Published screenshots are cropped of account details; no client secrets were ever captured. |

---

## 13. Failure modes

Detailed cases, expected copy and test IDs are in the edge-case catalogue, [edge-cases.md](edge-cases.md).

| Failure | Detection | Behaviour |
|---|---|---|
| Input matches nothing | P1 returns no developer domain | `run.error` (recoverable): "Couldn't identify a developer platform for X"; suggest name or URL |
| Ambiguous input | P1 returns > 1 candidate | Best match + "Assumed …" + "Did you mean" links (A15) |
| Not OAuth 2.0 | `authType ≠ oauth2` | Short guide: pattern `NOT_OAUTH2`, the auth type, what it means for the developer, sources |
| Official docs not found | Pass A yields < 2 official notes | Proceed with `R` notes; verdict claims tagged `?`; banner "No official documentation found" |
| Sources conflict | Contradicting notes on one topic | Both claims kept; `evidence.conflicts` entry; verdict uses the conservative value with tag `?` |
| Search or fetch errors | Server-tool result is an error object | Retry once; otherwise continue and record the gap as an unknown |
| Refusal | `stop_reason: refusal` after fallback | That stage fails; partial guide with the gap marked |
| Deadline reached | `getDeadline()` ≤ 20 s remaining | Stop new work; persist partial guide (`meta.partial`) |
| Probe blocked or rate-limited | Non-2xx/4xx pattern, timeout | Recorded as "probe inconclusive"; never becomes a claim |
| Composio metadata unavailable | Client error or endpoint absent | Fall back to snapshot + typical scopes; note in the Composio section |
| Redis unavailable | Adapter error | Generate and stream; skip caching and replay; show "Not persisted" |
| Rate limit or daily cap | Limiter rejects | 429 with a reset time; library and cached guides suggested |
| Copilot grounding failure | Post-check fails | "Not covered" response with a research offer |

---

## 14. CI/CD

**Workflows** (`.github/workflows/`):

| Workflow | Trigger | Jobs | Secrets | Gate |
|---|---|---|---|---|
| `ci.yml` | push, pull request | install (pnpm, cached) → typecheck → lint + format check → Vitest (fixtures, no network) → `validate-guides` (schema + invariants on `data/`) → `next build` → gitleaks | none | **Required for merge** |
| `eval.yml` | manual (`workflow_dispatch`) with inputs (app list, model overrides) | `run-eval` on the development or held-out app set ([eval.md](eval.md)); writes a report to `docs/eval-results/` and opens a pull request with it | `ANTHROPIC_API_KEY` | none |
| `health.yml` | weekly schedule + manual | `refresh-composio` → `check-staleness` (claims with `lastChecked` > 90 days); opens a pull request if the snapshot changed and an issue listing stale claims; reports "% of BYO toolkits with a fresh guide" | none (`GITHUB_TOKEN`) | none |

**Deploys.** The Vercel Git integration builds a preview deployment for every pull request and promotes `main` to production. Branch protection on `main`: pull request required, `ci.yml` green, linear history.

**Tests (no LLM in CI).**
- Schema round-trips.
- Invariants: each with a passing and a failing fixture.
- Difficulty and Do-this-next rule tables (table-driven).
- Error normalisation.
- Markdown render snapshots.
- Rate limiter.
- SSRF filter (private IPs, redirects).
- Pipeline orchestration against **recorded** model and tool responses.
- Copilot grounding post-check.

**Environment variables** (`.env.example`):

| Variable | Required | Used by |
|---|---|---|
| `ANTHROPIC_API_KEY` | for generation and copilot | pipeline, copilot |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | optional (in-memory fallback) | store, rate limits |
| `IP_HASH_SALT` | with Redis | rate limits |
| `GEN_PER_IP_PER_HOUR`, `GEN_PER_DAY`, `CHAT_PER_IP_PER_HOUR` | optional (defaults per A10) | rate limits |
| `COMPOSIO_API_KEY` | optional (A31, if the metadata endpoint is confirmed) | Composio client |

---

## 15. Demo and reviewer setup

**Run modes** (A35):

| Mode | Secrets | Works |
|---|---|---|
| Read-only | none | Home, primer, library guides, Markdown, `llms.txt`, error lookup over the library, MCP reads |
| Local generation | `ANTHROPIC_API_KEY` | Everything above + live runs and copilot; storage in memory ("Not persisted") |
| Full | + Upstash | Persistence, replay, permalinks for live guides, global limits |

Setup is two commands (`pnpm install`, `pnpm dev`) plus an optional `.env.local`.

**Demo runbook** (`docs/demo.md`, planned):
1. **Rehearsal:** run the development app set from [eval.md §4.1](eval.md#41-app-sets) plus a few likely requests that are not in the held-out set. This is for tuning prompts and rules only: rehearsal guides are deleted before the demo, so a live request is genuinely live. The held-out evaluation apps are never used for rehearsal.
2. **Pre-flight:** `/api/health` green; Anthropic usage headroom; daily cap reset.
3. **During the demo:** if a run fails, the run page shows the partial guide and the replay; the presenter can show the library guide for the same pattern.

**README contract** (short): what it is (2 sentences) · live link · 60-second tour · setup · key decisions (links to §1) · limitations (including A33's scope risk, untested enterprise gates, docs-only providers) · verification summary (links to the verification document).

**"How this was built" page contract:**
- The process in one screen (16 steps → decisions).
- The hypothesis results table (product §10).
- Hands-on evidence with cropped screenshots.
- The verification table: claim → method → verified / corrected / unverifiable, with every correction listed.
- Live-evaluation results.

---

## 16. Observability and metrics

| Signal | Where | Used for |
|---|---|---|
| Per-run timings, tokens, sources read, partial flag | `guide.meta` | Latency and cost budgets, evaluation |
| Claim check outcomes | `claim.check`, `evidence.corrections` | Accuracy guardrail (confirmed / downgraded / corrected rates) |
| Errors by stage | Vercel function logs (structured JSON lines with `runId`) | Debugging |
| "Did this match?" | `fb:{slug}:{version}` | North star (path accuracy), per stage |
| Fresh-guide coverage | `health.yml` report | Supply health: % of BYO toolkits with a guide checked in the last 90 days |

---

## 17. Traceability

**Product outputs → architecture.**

| Product output | Architecture |
|---|---|
| 1: predictability + evidence + agent/human split; Composio section | A7, A12, A13; `Step.owner`; `sections.composio` |
| 2: OAuth 2.0 scope; audience paths; admin gates | `pattern NOT_OAUTH2`; `StageVerdict` per audience; `adminKit` |
| 3: north star; proxy = accuracy | A27; [§16](#16-observability-and-metrics); A13 |
| 4: state network, owners, P1–P6 | `JourneyState`, `Owner`, `pattern`; navigator (A32) |
| 5: KPI leaves → fields; guardrail | Appendix A; invariants INV-1 to INV-9 |
| 6: know the path before building | Verdict-first page; A22, A24 |
| 7: primary builder; secondary coding agent | A29, A30; paste-into-agent block |
| 8: section order | `sections` order; render order |
| 10: users see; errors; account type | `usersSee`, A23, `inputs.accountType`, Blocked level |
| 11: personas A, B, C | [§10](#10-product-journeys) |
| 13: one pipeline; cuts | A2, A6; console driving still cut (A31); MCP reinstated (A30) |
| 14: anatomy + update | [§4](#4-data-model); A20–A34 |
| 15: verification sample, live eval | A6 corrections log; `eval.yml`; [§15](#15-demo-and-reviewer-setup) |
| 16: risks | [§12](#12-security-and-privacy), [§13](#13-failure-modes), [§18](#18-assumptions-open-questions-non-goals-risks) |

**Goals → architecture.**

| Goal | Architecture |
|---|---|
| G1 use and share | A4, A5, A29, A30; [§9](#9-sharing-and-export) |
| G2 start, next, effort, time, blockers | A22, A24, A26, A32, A23; `StageVerdict` |
| G3 agent vs. human | `Step.owner`; paste-into-agent block; MCP |
| G4 live generation | A2, A3, A8, A15; [§5](#5-pipeline) |
| G5 varied library | [§11](#11-library-build-flow) |
| G6 verification | A6, A13; `evidence.corrections`; "How this was built" |
| G7 investigate and attempt | A21 probes; A6 evidence packs |
| G8 link, repo, README, no credentials | A16, A19, A35; [§12](#12-security-and-privacy) |
| G9 focused scope | README; A33 risk statement |

---

## 18. Assumptions, open questions, non-goals, risks

**Assumptions.**
- Vercel Hobby: 300 s maximum function duration; a Pro plan would allow up to 800 s without design changes.
- Anthropic's server-side web tools return enough official documentation for most developer platforms. To be measured in the evaluation.
- Upstash's free tier is sufficient for demo traffic.

**Open questions** (resolved during implementation; outcomes recorded here):

| # | Question | Plan |
|---|---|---|
| Q1 | Does Composio expose toolkit metadata (scopes, auth scheme) through a public API or MCP? | **Settled 2026-12-06, not used.** The docs show `GET /api/v3.1/toolkits/{slug}` (field `composio_managed_auth_schemes`), but it needs an API key. The guides need only managed or bring-your-own, plus the callback, and both come key-free from the docs' Markdown pages (`pnpm refresh-composio`). Per-toolkit scope lists are dropped per A31; scopes come from provider docs. |
| Q2 | Which Composio callback, v1 or v3, does each library toolkit expect? | **Resolved 2026-12-06.** Composio's white-labelling page says to register `/api/v3/toolkits/auth/callback` and set the same URL as `oauth_redirect_uri`; some toolkit defaults use the supported legacy `/api/v1/auth-apps/add`. All five library toolkit pages still show v1. The callback claim recommends v3, names v1 where the toolkit page shows it, and insists the two values match. `pnpm refresh-composio` re-reads the pages. |
| Q3 | With a custom redirect forwarder on the developer's domain, can Google brand verification pass? | **Open (not tested).** It needs an owned domain and a completed brand verification. The Gmail guide states the blocker as tested (`T`: registering Composio's callback adds `composio.dev`, which a customer cannot verify) and says whether a forwarder clears it is untested. |
| Q4 | Which MCP route-handler library fits Next.js on Vercel? | **Resolved 2026-12-06 (M7).** `mcp-handler` 2.5.0 (Vercel Labs) on `@modelcontextprotocol/server` 2.4.0, pinned. Stateless Streamable HTTP: it serves the 2026-07-28 protocol and falls back for 2025-era clients from one handler, with no session store (Redis not needed). Checked against its README; tested with the official client in-process and with Claude Code over HTTP. |
| Q5 | Do the restricted-data-on-servers rules imply that agents running through Composio's backend always need a security assessment for Gmail restricted scopes? | **Partly settled.** Google's rule is official (`S`): storing *or transmitting* restricted-scope data on servers requires the assessment. Whether data passing through Composio's backend counts for every agent is not stated by Google or Composio, so the guide applies the rule without claiming more. |

**Non-goals.**
- Driving provider consoles or signing in on anyone's behalf (A31).
- User accounts, or storing user-typed text server-side (A32).
- Completing provider reviews.
- Scraping behind logins.
- Non-OAuth-2.0 setup guides beyond a short note.

**Risks.**

| Risk | Mitigation |
|---|---|
| Scope (A33) exceeds the 6–8 h budget | Build order puts the core first; the README states what is complete |
| Live latency over budget | Parallel P2/P2b and P3; deadline handling; streaming; Pro plan option |
| Model states something wrong confidently | Evidence-only drafting, INV-4, Opus self-check, A13, verification sample |
| Provider policy drift | `lastChecked`, weekly staleness report, 7-day live freshness |
| Probe misuse | SSRF controls, fixed request shapes, rate limits |

---

## Appendix A. Coverage matrix

**Problem requirements → features.**

| Requirement (from the problem statement) | Feature |
|---|---|
| Look up an app | Home search; library list; `/llms.txt`; MCP `list_guides` |
| Get a guide they can use and share | Permalinks, OG previews, Markdown, share menu (A29) |
| Know what to do next | Do this next (A24); navigator (A32) |
| Where to start | Start now; Do this next at S2 |
| How much time and effort, including any wait | `StageVerdict.effort`, `wait` with basis |
| How to proceed when they hit a blocker | Blockers and recovery; error lookup (A23); navigator S8/S9; reviewer reply |
| How easy or difficult | Difficulty rule (A22) |
| Requirements and nuances | Scopes and options; start now; users see; after approval; Composio section |
| What an agent can do vs. where they take over | `Step.owner`; paste-into-agent block; MCP |
| Submit a name or website; live guide for any app | `/api/runs`; P0–P5; A15 |
| Investigate and attempt; findings shape guidance | P2 research; A21 probes; A6 evidence packs |
| Clear about tested / sourced / uncertain | Tags incl. `T-probe`; A13; Evidence section |
| Useful without explanation | Verdict-first page; primer (A25); cold-read check |
| Few varied apps | Five library guides across P1, P3, P4, P5/P6 |
| Verification sample with corrections | A6 corrections log; verification document; "How this was built" |
| Link, repo, short README, no credentials | A16, A19, A35; [§12](#12-security-and-privacy) |
| Understand what a provider OAuth app is | Primer (A25); product.md §1 |

**KPI leaves, north star and supply health → features.**

| Leaf | Feature |
|---|---|
| KPI A1 own app? | `needOwnApp` + Composio snapshot (A11) |
| KPI A2 review known before building | `StageVerdict.reviewRequired`, `trigger`, difficulty |
| KPI A3 least privilege | `scopes.tiers`, `scopes.options`; re-tailor |
| KPI B1 effort | `StageVerdict.effort` |
| KPI B2 wait | `StageVerdict.wait` (range, basis, unknown) |
| KPI B3 cost | `StageVerdict.cost` (one-off, recurring) |
| KPI C1 registration errors | Steps with exact values; `composio.callbackUri` |
| KPI C2 assets before submission | Start now; submission checklist (A26) |
| KPI C3 first-submission approval | Submission checklist; blockers; reviewer reply |
| KPI D1 admin gate | `adminKit` + admin note |
| KPI D2 caps, token expiry | `usersSee`; briefing note; after approval |
| Guardrail accuracy | Invariants, Opus self-check, A13, verification sample |
| North star | "Did this match?" (A27) |
| Supply health | Composio slugs (A28); `health.yml` coverage metric |
