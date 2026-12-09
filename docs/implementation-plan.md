# Implementation plan

> **Status:** Accepted · **Last updated:** 2026-12-05 · **Owner:** project maintainer
>
> **Summary.** This plan turns [`architecture.md`](architecture.md) into ten milestones (M0–M9). Each milestone ends in a merged pull request, a green CI run and a deployed preview. The order puts the core first: guide data, pipeline, guide page, library. Every milestone leaves the product shippable. The full scope is estimated at about 21 hours over two working days, with an Anthropic budget of $25 tracked by a usage ledger that refuses runs past the limit. Each milestone lists its tasks (with file paths), acceptance criteria that can be checked, tests, cost, human-only actions and risks, and every architecture decision A1–A35 is mapped to the milestone that delivers it (later decisions, A36–A45, are logged in architecture.md).

---

## Contents

- [1. Planning decisions](#1-planning-decisions)
- [2. Roles and human-only actions](#2-roles-and-human-only-actions)
- [3. Working agreement](#3-working-agreement)
- [4. Milestone overview](#4-milestone-overview)
- [5. Milestones in detail](#5-milestones-in-detail)
- [6. Budget and usage ledger](#6-budget-and-usage-ledger)
- [7. Definition of done](#7-definition-of-done)
- [8. Risks](#8-risks)
- [9. Open questions: where they are resolved](#9-open-questions-where-they-are-resolved)
- [10. Traceability: decisions to milestones](#10-traceability-decisions-to-milestones)

---

## 1. Planning decisions

These decisions apply to the build process; product and system decisions are in [architecture.md §1](architecture.md#1-decisions).

| # | Decision |
|---|---|
| IP1 | **Time:** about 21 h of build over ~2 working days; the deadline is flexible. |
| IP2 | **Work mode:** Claude Code implements each milestone end to end (code, tests, docs) and opens a pull request; the maintainer reviews the preview deploy and approves. The maintainer acts only for logins, keys, terms and reviews. |
| IP3 | **Git:** one branch and pull request per milestone (`m1-foundation`, …), merged with green CI and a preview link. Conventional Commits; commits carry the Claude co-author line. |
| IP4 | **Cadence:** while a pull request is in review, the next milestone proceeds on a branch stacked on it and is rebased after merge. Review feedback is applied before merge. |
| IP5 | **Overruns:** if a milestone exceeds its estimate by more than 50 %, work pauses with a status report and options (simplify, defer, continue). |
| IP6 | **Visibility:** the GitHub repository (`Arvind710/oauth-guide`) stays private until submission; it is made public after a full-history secret scan (M9). |
| IP7 | **Anthropic access:** an API key created by the maintainer, placed in `.env.local` by the maintainer (never read, printed or committed by the agent), in Vercel environment variables and as a GitHub Actions secret for `eval.yml`. |
| IP8 | **Budget:** $25 total Anthropic spend for development, library generation, evaluation and rehearsal, enforced by a usage ledger with a hard stop ([§6](#6-budget-and-usage-ledger)), plus a spend limit set by the maintainer in the Claude Console. |
| IP9 | **Accounts:** Vercel (Hobby), Upstash via the Vercel Marketplace, Composio (API key used only to resolve open question Q1). |
| IP10 | **Runtime:** Node 24 LTS (as in A19), pnpm 9, latest stable Next.js at M1 (App Router). |
| IP11 | **UI:** Tailwind CSS + shadcn/ui; light and dark themes; opens in light (changed 2026-12-06 from following the system setting); layout modelled on Composio's docs. |
| IP12 | **Library review:** Claude Code checks each generated guide against its hands-on log and cited sources and logs corrections; the maintainer spot-checks in the pull request (verdict, steps, every corrected claim). |
| IP13 | **Doc order:** `edge-cases.md` and `eval.md` are written **before** building (M0), so tests and the evaluation harness are built against them. |
| IP14 | **Evidence:** published screenshots have GitHub handles, emails and account names redacted; originals stay outside the repository. The maintainer approves the redacted set. |
| IP15 | **Model tests in CI:** responses from 2–3 real runs are recorded as fixtures; CI replays them, with no network and no spend. |
| IP16 | **URL:** `oauth-path.vercel.app` (a suffixed name if taken). *M1 outcome:* `oauth-path.vercel.app` belongs to another account; Vercel assigned `oauth-path-seven.vercel.app`, so the production domain is **`oauth-guide-hub.vercel.app`** (maintainer's choice). |
| IP17 | **Library content:** Microsoft guide = **Outlook** (mail + calendar; Teams and OneDrive share the provider path). Shopify guide defaults to a **public app**, with the per-store custom app as the private branch. |

---

## 2. Roles and human-only actions

**Claude Code** writes all code, tests, scripts and documents; runs local checks; creates branches, commits and pull requests with `gh`; configures Vercel and GitHub through their CLIs where the maintainer is already signed in.

**The maintainer** does everything that involves identity, money, legal terms or final judgement:

| When | Action | Why it is human-only |
|---|---|---|
| Before M1 | Create the Anthropic API key; set a Console spend limit of $25; put the key in `oauth-guide/.env.local` | Secret handling, billing |
| M1 | `vercel login`; create/link the Vercel project to the GitHub repository; accept any terms | Account identity, terms |
| M1 | Add Upstash Redis from the Vercel Marketplace (free tier) to the project | Account, terms |
| M1 | Add `ANTHROPIC_API_KEY` to Vercel environment variables (Production + Preview) and as a repository secret | Secret handling |
| M5 | Create a Composio API key; put it in `.env.local` as `COMPOSIO_API_KEY` (optional for Q1) | Account, secret |
| M5 | Approve the redacted screenshot set | Privacy judgement |
| Each milestone | Review the pull request and preview deploy; approve or request changes | Final judgement |
| M9 | Make the repository public; submit | Outward-facing action |

The agent never reads, prints or commits secret values. Scripts check that a variable is **set**, never what it **is**.

---

## 3. Working agreement

**Milestone loop.**

```mermaid
flowchart LR
  a["Branch mN from main or from the open mN-1"] --> b["Implement tasks"]
  b --> c["Local: typecheck, lint, test, build"]
  c --> d["Update docs touched by the milestone"]
  d --> e["Open PR: summary, acceptance checklist, preview link, spend"]
  e --> f["CI green + Vercel preview"]
  f --> g["Maintainer review"]
  g -->|changes requested| b
  g -->|approved| h["Merge, rebase any stacked branch"]
```

**Pull request template content** (`.github/pull_request_template.md`, created in M1):
- What changed and why, with links to the decisions served (A#).
- Acceptance criteria as a checklist, copied from this plan.
- Tests added or changed.
- Evidence tags on any new claims; no secrets; API spend for the milestone (from the ledger).
- The preview URL.

**Status reporting.** At the end of each milestone, the PR description states: done, deviations from this plan (with reasons), spend, and the next milestone.

**Changing the plan.** A deviation that changes an architecture decision is recorded in architecture.md §1 (as a refinement or reversal) in the same pull request. Smaller deviations are recorded in the PR description.

---

## 4. Milestone overview

| ID | Milestone | Depends on | Estimate | Est. spend | Deployable outcome |
|---|---|---|---|---|---|
| M0 | Remaining design docs | — | 1.0 h | $0 | `edge-cases.md`, `eval.md` accepted |
| M1 | Foundation and CI/CD | M0 | 2.0 h | $0 | Empty app live on Vercel; CI gates enforced on `main` |
| M2 | Guide schema, rules, renderers | M1 | 2.0 h | $0 | Schema, invariants, difficulty, Do this next and Markdown render, fully unit-tested |
| M3 | Agent pipeline and live runs | M2 | 3.5 h | $3.60 | A live guide can be generated, streamed and replayed |
| M4 | Guide page, home, sharing basics | M3 | 3.0 h | $0.90 | Usable product: search → watch → read → share → Markdown |
| M5 | Evidence and library | M4 | 2.5 h | $3.60 | Five reviewed library guides; curated evidence; Composio snapshot |
| M6 | Copilot (journey navigator) | M5 | 2.5 h | $0.90 | Navigator, grounded Q&A, re-tailor, research follow-up, notes |
| M7 | Share menu, link previews, MCP | M5 | 1.5 h | $0.45 | Full share menu; MCP server usable from Cursor / Claude Code |
| M8 | Evaluation, verification, health | M5 (M6/M7 for full eval) | 2.0 h | $7.40 | Eval report, verification table, weekly health job |
| M9 | Hardening and submission | all | 1.5 h | $4.50 | README, "How this was built", demo rehearsal, repo public |
| | **Total** | | **21.5 h** | **$21.35** planned + $3.65 tuning and reserve = **$25** | |

**Critical path:** M0 → M1 → M2 → M3 → M4 → M5 → M8 → M9. M6 and M7 can proceed in parallel after M5.

**Shippable checkpoints.** After M4 there is a working product (live guides, sharing). After M5 there is the full core: library plus live generation. Each later milestone adds to a product that already works.

---

## 5. Milestones in detail

Each milestone lists **tasks** (with paths), **acceptance criteria** (AC, all must pass), **tests**, **human actions** and **risks**.

### M0 · Remaining design docs (1.0 h)

**Tasks**
1. `docs/edge-cases.md`: one row per case: input or condition → detection → expected behaviour → user-facing copy → test ID. It covers at least every failure in [architecture §13](architecture.md#13-failure-modes), plus input edge cases (URLs with paths, non-English names, apps with multiple products, deprecated APIs, apps that are themselves OAuth providers for others, guides whose provider changed policy recently).
2. `docs/eval.md`: verification-sample method (~50 claims: 10 per library guide, stratified by section, checked by hands-on log or primary source) and live-agent evaluation (the 8 apps, scoring rubric, pass thresholds from [product.md §15](product.md#15-measurement), how results are recorded).
3. Update `docs/README.md` statuses.

**AC**
- Every failure mode in architecture §13 has an edge-cases row with a test ID.
- eval.md defines each metric, its unit, its threshold, and the file the results land in.

**Human:** review both documents.

### M1 · Foundation and CI/CD (2.0 h)

**Tasks**
1. Initialise git in `oauth-guide/`. Create the private GitHub repository `Arvind710/oauth-guide` (`gh repo create --private`) and push the existing docs as the first commit (`docs: product and architecture`).
2. Scaffold Next.js (App Router, TypeScript strict, ESLint, Tailwind) with pnpm. Add Prettier, Vitest, shadcn/ui (init + `button`, `dropdown-menu`, `sheet`, `tabs`, `tooltip`, `badge`, `card`, `input`, `collapsible`), and theme switching that follows the system.
3. `.nvmrc` (24), `engines.node: ">=24 <25"`, `packageManager: pnpm@9`.
4. `lib/env.ts`: Zod-validated environment with every variable optional except where a feature needs it. Feature checks such as `hasAnthropic()` and `hasRedis()` report whether a variable is set, never its value.
5. `lib/store/`: a `Store` interface with `redis.ts` (Upstash) and `memory.ts`, selected by `hasRedis()`; `keys.ts` with every key from [architecture §8](architecture.md#8-storage).
6. `lib/ratelimit.ts` (Upstash Ratelimit; in-memory fallback) with A10 limits from the environment.
7. `app/api/health/route.ts` (reports booleans only).
8. Repository hygiene: `LICENSE` (MIT), `SECURITY.md`, `.env.example`, `.gitignore` (includes `.env*` except `.env.example`, and `.ledger/`), `.github/pull_request_template.md`, `.github/dependabot.yml`.
9. `.github/workflows/ci.yml`: install (pnpm cache) → typecheck → lint → format check → test → `validate-guides` (no-op until M2) → build → gitleaks.
10. Vercel: link the project (`vercel link`), set the project name `oauth-guide`, confirm Node 24, Git integration on. Upstash added by the maintainer; environment variables pulled with `vercel env pull` for local development.
11. Branch protection on `main` (`gh api`): pull request required, `ci` check required, linear history. *M1 outcome:* GitHub's free plan doesn't offer branch protection for private repositories, so it is applied in M9 when the repository becomes public. Until then: merge commits are disabled (squash/rebase only, linear history), branches are deleted after merge, and nothing merges without green CI by working agreement.

**AC**
- `pnpm install && pnpm dev` serves a placeholder home page with **no** `.env.local`.
- `/api/health` returns `{anthropic, redis}` booleans without values.
- A pull request shows the `ci` check, and merging is blocked while it fails.
- The production URL `oauth-path.vercel.app` serves the placeholder; each pull request gets a preview URL.
- gitleaks passes on the whole history.

**Tests:** env parsing (missing/present), memory store contract, rate limiter (allow/deny/reset).

**Human:** API key in `.env.local`; Vercel login and link; Upstash from the Marketplace; secrets in Vercel and GitHub.

**Risks:** the Vercel project name is taken → use a suffixed name and record it here.

### M2 · Guide schema, rules, renderers (2.0 h)

**Tasks**
1. `lib/schema/guide.ts`: Zod schema exactly as in [architecture §4](architecture.md#4-data-model), with inferred types. Also `provider-path.ts` and `events.ts` (the SSE union).
2. `lib/rules/invariants.ts`: INV-1 to INV-9 as pure functions returning a typed violation list.
3. `lib/rules/difficulty.ts`: the A22 rule table, with named threshold constants and `difficultyReason`.
4. `lib/rules/do-this-next.ts`: the A24 algorithm, producing the `byState` map for all journey states.
5. `lib/rules/errors.ts`: error-string normalisation and token-overlap matching.
6. `lib/render/markdown.ts`: guide → canonical Markdown (every claim with tag; numbered sources). Also `admin-note.ts` and `briefing-note.ts`.
7. `scripts/validate-guides.ts`: validates every JSON file in `data/library` and `data/providers` against the schema and invariants; wired into CI.
8. Two **hand-written golden fixtures** (`tests/fixtures/guides/`): a valid P1 guide and a P3 guide with a `blocked` stage. Used by renderer and rule tests until real guides exist.

**AC**
- Each invariant has a passing and a failing fixture test.
- The difficulty rules are tested row by row, including boundary values (exactly 1 week, exactly 8 weeks, unknown wait, Blocked precedence).
- Markdown render snapshots are stable, and the render of a guide contains every claim ID's text and source URL.
- CI runs `validate-guides`; a deliberately broken fixture fails it (verified in a test, not committed broken).

**Tests:** as above; aim for ≥ 90 % line coverage on `lib/rules` and `lib/schema`.

### M3 · Agent pipeline and live runs (3.5 h, ~$3.60)

**Tasks**
1. `lib/ledger.ts` + `.ledger/usage.jsonl` (gitignored): record model, input/output tokens and estimated cost per call. `assertBudget(estimate)` refuses a run when the remaining budget < estimate. Used by scripts and by local development runs; production runs log usage to `guide.meta` instead.
2. `lib/agent/anthropic.ts`: the SDK client with the model-call contract of [architecture §5.3](architecture.md#53-model-call-contract):
   - streaming;
   - effort per stage;
   - structured output via `output_config.format`;
   - refusal fallback beta;
   - `pause_turn` continuation (≤ 3);
   - prompt caching of the system prompts and schemas.
3. Stages:
   - `resolve.ts` (P1).
   - `research.ts` (P2 passes A and B). `web_fetch` only fetches URLs already present in the conversation, so the developer-domain URL from P1 is included in the P2 prompt.
   - `probes.ts` (P2b) with the SSRF-safe fetcher.
   - `draft.ts` (P3, three groups in parallel).
   - `selfcheck.ts` (P4: rules first, then Opus verdicts applied in code per A13).
   - `derive.ts` (P4b).
4. `lib/agent/pipeline.ts`: orchestration, event emission, the `getDeadline()` stop at 280 s with partial persistence, Redis event append.
5. `app/api/runs/route.ts` (POST → SSE, rate limit and daily cap) and `app/api/runs/[id]/events/route.ts` (replay).
6. `app/runs/[id]/page.tsx`: activity feed plus sections appearing as drafted, with checked/downgraded/corrected markers. Unstyled beyond shadcn defaults (styling in M4).
7. `lib/composio/snapshot.ts`: read `data/composio-managed.json`. A **temporary** minimal snapshot (gmail, github, notion, outlook, shopify) is committed here and replaced in M5.
8. `scripts/record-fixtures.ts`: runs the pipeline for **GitHub, Gmail and one non-OAuth-2 app**, saving raw API responses to `tests/fixtures/runs/`. `tests/pipeline.test.ts` replays them.
9. Prompts in `lib/agent/prompts/*.ts`, one file per stage, each with a header comment listing its responsibilities and rules (A18).

**AC**
- Generating "Asana" (development set) locally streams `run.started` → activity → `section.ready` × 3 → `claim.checked` … → `run.done` in ≤ 180 s, and the stored guide passes `validate-guides` rules.
- Every source URL in a generated guide appears in that run's tool results (INV-4) — asserted in the replay test.
- A non-OAuth-2 app (e.g. an API-key-only service) yields a `NOT_OAUTH2` short guide.
- Reloading `/runs/[id]` mid-run replays the events so far and continues.
- Killing the client mid-run still persists the guide.
- A forced deadline (test hook) produces `meta.partial = true` with unknowns for unfinished sections.
- The ledger shows spend ≤ $3.60 for the milestone (or the deviation is explained).

**Tests:** replay of recorded fixtures (no network); SSRF filter (private IPs, IPv6 loopback, redirect to a private host); `pause_turn` and refusal handling with synthetic responses; event ordering.

**Risks**
- Latency over budget → measure per stage, then tighten `max_uses` before cutting scope.
- Structured-output schema too large for one call → keep the three draft groups as separate schemas.

### M4 · Guide page, home, sharing basics (3.0 h, ~$0.90)

**Tasks**
1. Design tokens and layout: Composio-docs-like typography and spacing; a three-column guide layout (TOC | guide | copilot placeholder) with a responsive collapse.
2. Guide components (`components/guide/`):
   - `VerdictCard` (per-stage difficulty, trigger, effort, wait with basis, cost, review, Do this next).
   - `ClaimText` (tag chip, source popover, check status).
   - `StepsByStage` (owner badges, environment, submission checklist).
   - Section components for all 10 sections, plus After approval and Your options.
   - `EvidenceSection` (conflicts, corrections, unknowns).
3. Routes:
   - `/guides/[slug]` (library precedence, then latest live).
   - `/guides/[slug]/v/[version]`.
   - `/guides/[slug].md`.
   - `/llms.txt`.
4. Home: search box (name or URL), the "Tailor it" collapsible (audience, use case, account type, data on servers), OAuth primer (A25), error lookup (A23), library list (placeholder entries until M5).
5. Error lookup API `/api/errors` and index writes at P5.
6. "Did this match?" per stage: `/api/feedback` with its limit.
7. Basic share: "Copy link" and "Copy as Markdown".
8. Freshness (A5): 7-day reuse for identical inputs; a "Regenerate" button.
9. Accessibility: keyboard navigation, focus states, colour contrast in both themes, `aria` on interactive elements.

**AC**
- A generated guide renders every section; no claim is shown without its tag.
- Markdown at `/guides/{slug}.md` matches the renderer's snapshot for the same guide.
- A permalink still shows its version after a regeneration.
- The error lookup finds `AADSTS16000` and `Error 403: access_denied` from the fixtures.
- Lighthouse accessibility ≥ 95 on the guide page, in light and dark themes.
- The read-only mode (no secrets) serves the home and fixture guides.

**Tests:** component tests for `VerdictCard` and `ClaimText` (tag and status rendering); route tests for `.md` and `llms.txt`.

**Outcome (2026-12-06).** Done with no paid runs: rendering was checked on recorded fixtures and on two sample guides replayed from the M3 recordings. Lighthouse accessibility 100 on the home page and both sample guides, light and dark. Deviations:
- **Sample guides** (`data/samples/`, `pnpm build-samples`): the home list and read-only mode need real guides before the M5 library exists. They are labelled "Sample" and lose to library and live guides.
- **Error-lookup corpus** (`err:all`) and **guide index** (`guides:index`) keys added: fuzzy matching needs the whole corpus, and the home list and `llms.txt` need the set of live slugs (architecture §8).
- `/guides/{slug}.md` is a rewrite to `/guides/{slug}/md` (a route segment can't carry an extension); `?v=` selects a version.
- The status code of an unknown guide page is 200 with a not-found page and `noindex`: the page shell streams before the lookup (Cache Components). `.md` and the APIs return 404.

### M5 · Evidence and library (2.5 h, ~$3.60)

**Tasks**
1. `docs/evidence/`:
   - `sources.md` (moved from the product.md appendix, which then links to it).
   - `hands-on/{google,github,notion,microsoft}.md` (curated logs, renamed IDs GC/GH/N/M).
   - `developer-reports.md` (DR1–DR13 with short quotes and links).
   - Redacted screenshots (IP14).
2. `data/evidence-packs/{gmail,github,notion,outlook}.md`: hands-on facts as `T` evidence notes (fact, location in the log, screenshot ID). Shopify has no pack (docs only; stated in its guide).
3. `data/providers/{google,microsoft}.json`: ProviderPath facts reviewed against the sources.
4. `scripts/refresh-composio.ts`: fetch the managed-auth directory into `data/composio-managed.json` (with `fetchedAt`); confirm the toolkit slugs for the library (`gmail`, `github`, `notion`, `outlook`, `shopify`). Resolve **Q1**: check Composio's API/MCP for toolkit metadata with the maintainer's key; implement `lib/composio/metadata.ts` if available, else record the fallback in architecture.md §18.
5. Resolve **Q2**: re-read each library toolkit page for the callback URI; record it in each guide's Composio section.
6. `scripts/generate-library.ts`: run the pipeline with the evidence pack and provider path for each of the five apps; write drafts to `data/library/drafts/` (gitignored).
7. Review (IP12): diff each draft against its hands-on log and cited sources. Apply corrections with `reviewedBy: "human"` only after the maintainer's spot-check. Log every correction in `docs/evidence/library-corrections.md` (claim, before, after, reason, source), which feeds the verification sample.
8. Commit `data/library/*.json`; the home page lists the library.

**AC**
- Five library guides pass `validate-guides`.
- Each `T` claim cites a hands-on log section or screenshot ID.
- The Microsoft guide marks P4 gates as `S`/`DR`-backed and untested, and the tenant prerequisite as `T` (M1).
- The Shopify guide states that it has no first-hand evidence.
- No screenshot in the repository contains a handle, email or account name (checked by the maintainer).
- `library-corrections.md` exists, even if a guide had no corrections (then it says so).

**Human:** Composio API key; approval of the redacted screenshots; spot-check of each library guide.

**Risks:** Composio's directory page changes shape → the snapshot script fails loudly, and the previous snapshot is kept.

**Outcome (2026-12-06).** Done. All five library guides were generated, reviewed and approved by the maintainer; all AC met. Spend $4.78 against ~$3.60 (+33%, under the 50% pause): the first GitHub run failed at validation (a hands-on quote over 300 characters) and was repeated after the fix. Deviations:
- **No Composio API key needed.** Q2 was settled from Composio's white-labelling page: register the v3 callback, and set the same URL as `oauth_redirect_uri`. v1 is a supported legacy default, and all five toolkit pages still show it. Q1 was settled without the metadata API (architecture §15). The directory and the callbacks come from the docs' Markdown pages.
- **Hands-on notes** are a new note kind, `hands_on`, which draft tags `T`. Each note links to a finding's anchor in `docs/evidence/hands-on/`. `validate-guides` rejects a library `T` claim without such a link.
- **`pnpm review-library`** applies the corrections in `data/library/corrections/{slug}.json` and refreshes the Composio claims from the snapshot. It records each claim's original text and writes `library-corrections.md`. `--approve` sets `reviewedBy: "human"`. In total: 39 corrections, 23 of them citation fixes, and 2 confident claims that were wrong (both Gmail `T` overstatements).
- **Screenshots:** one per finding (21), saved as PNG without metadata. Five needed redaction: a handle, two avatars, a client ID and Microsoft trace IDs.
- **Tests** that exercise sample and live precedence now point the loader at a temporary data folder (`GUIDE_DATA_DIR`). An earlier test wrote into `data/library/` and deleted the file afterwards.

### M6 · Copilot: journey navigator (2.5 h, ~$0.90)

**Tasks**
1. `lib/copilot/navigator.ts`: the stage table (S0–S12 → highlighted sections, surfaced blockers), the `set_stage` mapping and validation.
2. Navigator state in `localStorage` + URL serialisation (`?at=&done=`). "Share my progress" button.
3. `lib/copilot/tools.ts`:
   - `ask_guide` and `set_stage`.
   - `retailor_guide` (diff shown, starts a run on confirmation).
   - `research_followup` (confirmation required; scoped P2–P4; merge as a new version).
   - `find_error`, `draft_admin_note`, `draft_reviewer_reply`.
4. `lib/copilot/loop.ts` + `app/api/copilot/route.ts`: Sonnet 5.5 at effort `low`, `tool_choice: auto`, strict schemas, ≤ 4 tool calls per turn, streamed. Grounding post-check: every cited claim ID exists and is referenced, otherwise a "not covered" answer.
5. The panel UI: quick picks for "Where are you?", the chat, narration mode during runs (input disabled until `run.done`), a mobile sheet.
6. Highlighting: the guide reacts to the navigator state (highlighted sections, greyed-out done steps, Do this next for the state).

**AC**
- Saying "we submitted three weeks ago" sets S8 and changes Do this next to the S8 entry, with no model call needed for the page update.
- An uncovered question gets "Not covered… Research it?". Confirming produces a new guide version with tagged, self-checked claims, and the answer cites them.
- A grounding failure (fixture with an invented claim ID) yields "not covered".
- A progress URL opened in a fresh browser restores the same view.
- No chat text or navigator state is sent to storage (asserted on the API payloads).

**Tests:** stage mapping table; grounding post-check; URL state round-trip; tool schema validation.

**Outcome (2026-12-06).** Done; all AC met, spend $0.27 of ~$0.90. Live checks on a local server with the in-memory store (so nothing reached production): a cited answer on Gmail review time and cost; "we submitted three weeks ago, what should we do?" set S8 and answered with citations; an uncovered question (Chrome extension reusing a web client) got "not covered", and confirming research produced a new version with four claims (three `S` from Google's docs, one honest `?`), which the next answer cited. Follow-up research costs ~$0.08–0.10 and takes ~30 s; copilot turns cost ~$0.03 for the first (cache write) and under $0.01 after. 270 tests. Deviations and fixes ([architecture §6, As built](architecture.md#6-copilot-journey-navigator)):
- **No `ask_guide` tool:** claims sit in a cached system prompt and each turn ends with an `answer` tool.
- **Follow-ups as data:** `sections.followUps` and `meta.followUpOf`; a follow-up version of a library guide is served as the library guide. `saveGuideVersion` now does what the pipeline's persistence did, so runs and follow-ups write identically.
- **Found in the live run, fixed with tests:** strict tool use rejects `maxItems` (400), so tool schemas go through the SDK's schema transform; the store singleton moved to `globalThis` (Next.js gave route handlers and pages separate in-memory stores, so a new version's permalink 404'd locally); one "Research it?" per turn.
- **Pre-existing fix:** claims with sources rendered a `<details>` inside a `<p>` (invalid HTML, a hydration error on every guide page); those wrappers are now `<div>`s. Duplicate source URLs in a claim no longer collide as React keys.

### M7 · Share menu, link previews, MCP (1.5 h, ~$0.45)

**Tasks**
1. The share menu (A29) as a shadcn dropdown, modelled on Composio's docs menu: copy link (latest/version), copy page as Markdown, view as Markdown, open in Claude / ChatGPT / Perplexity, copy MCP server URL, connect to Cursor / VS Code.
2. `app/guides/[slug]/opengraph-image.tsx` and metadata: title = product + pattern; description = the public-stage verdict line.
3. Paste-into-your-coding-agent block: agent-owned steps, exact values (redirect URI, scopes), stop points.
4. Resolve **Q4**: choose and pin an MCP route-handler library for Next.js on Vercel (verify against its current documentation). Implement `app/api/mcp/route.ts` with the four tools of [architecture §7](architecture.md#7-runtime-and-api); `generate_guide` is rate-limited and returns a run URL.

**AC**
- Pasting a guide link into Slack or Notion unfurls with title, verdict and image (checked on a preview deploy).
- The Open-in links contain the `.md` URL and open the assistant with the prompt.
- Claude Code or Cursor connected to the MCP URL can `list_guides`, `get_guide("github")` and `find_error("AADSTS16000")`.
- `generate_guide` returns a run URL and counts against the generation limit.

**Tests:** MCP tool handlers (unit, with the memory store); OG metadata route.

**Outcome (2026-12-06).** Built; $0 model spend (the MCP check used Claude Code on the maintainer's plan, not the API budget). 281 tests. Q4 resolved: `mcp-handler` 2.5.0 + `@modelcontextprotocol/server` 2.4.0, pinned ([architecture §18](architecture.md#18-assumptions-open-questions-non-goals-risks)). AC status:
- **MCP (met):** a headless Claude Code session given only this server (`--strict-mcp-config`, local server) called `list_guides`, `get_guide("github")` and `find_error("AADSTS16000")` and reported the five slugs, the GitHub heading and the Outlook blocker URL. The same calls run in CI through the official MCP client against the route handler in-process.
- **`generate_guide` (met, in tests):** returns the run URL; an identical request attaches to the running one without using the limit; the sixth distinct app in an hour is refused.
- **Open-in links (met):** each link's `q` is the prompt containing the `.md` URL (unit test). Not clicked through: opening them would send the prompt to third-party assistants from the maintainer's accounts.
- **Unfurl (partly met):** `og:` tags and the image are correct locally and in tests. Slack and Notion fetch only public URLs, so the real unfurl is checked on the production domain after merge; previews sit behind Vercel Authentication.

Deviations: one-click Cursor / VS Code install links replaced by copyable configuration (formats not confirmable from the vendors' current docs; [architecture §9, As built](architecture.md#9-sharing-and-export)); `/api/runs` start logic moved to `beginRun` so MCP shares it; `GuideSummary` gained `pattern`. **GitHub pattern (resolved after merge, maintainer delegated the call):** the reviewed GitHub guide was P2 (GH4's trust signals read as an end-user warning) against P1 in product step 6. Corrected to P1 / Easy as GITHUB-4 in [library-corrections.md](evidence/library-corrections.md): the signals are neutral and no review removes them.

### M8 · Evaluation, verification, health (2.0 h, ~$7.40)

**Tasks**
1. `scripts/run-eval.ts` (`--set dev|heldout`): runs an app set from [eval.md §4](eval.md#4-live-agent-evaluation) (fresh runs, cache bypassed, apps run one after another). It computes every automatic metric in eval.md §4.3 (LE-2 candidates, LE-3 to LE-6, LE-10 to LE-13) and writes `docs/eval-results/{date}-{set}.json` plus a draft `.md` report with the per-app table from eval.md §9.
2. Answer key: write `docs/eval-results/answer-key.md` from official sources (eval.md §4.2); maintainer spot-check; **commit it before the first held-out run**.
3. Development-set runs for tuning (repeatable within budget). Then freeze the code and run the held-out set **once** (eval.md E3). Grade the judged metrics (LE-1, LE-7 to LE-9) with the rubric in eval.md §4.4.
4. `.github/workflows/eval.yml`: manual dispatch with inputs (`set`, optional app list, model overrides), using the repository secret. Opens a pull request with the report.
5. Verification sample (G6): `scripts/sample-claims.ts` draws 10 claims per library guide by stratum with seed `20261205` (eval.md §3.1). Each is checked per eval.md §3.2. Results go to `docs/verification.md`, with every correction and sibling check fixed in the library in the same pull request.
6. Copilot grounding check: `tests/eval/copilot-questions.json` (15 questions, fixed before the run) and `docs/eval-results/{date}-copilot.md` (eval.md §5).
7. `scripts/check-staleness.ts` + `.github/workflows/health.yml`: weekly and manual. Refresh the snapshot, list claims with `lastChecked` > 90 days, open a pull request if the snapshot changed and an issue listing stale claims, and report "% of BYO toolkits with a fresh guide".
8. If a held-out gate is missed: follow eval.md §4.6. Report the miss, fix on the development set, and optionally run an "after fixes" held-out run, reported beside the first one. The "after fixes" run is paid from the reserve, with maintainer approval.

**AC**
- The answer key's commit precedes the held-out run's commit in history.
- The held-out report shows the gates of eval.md §4.3 (LE-1 ≥ 7/8, LE-2 = 0, LE-3 median ≤ 120 s, LE-4 to LE-6 met) — or, if not met, states the miss, the diagnosis and the fix, without replacing the first result.
- `verification.md` lists 50 claims with VS-2 = 0 (no confident-wrong claim remains in the library), every correction and unverifiable claim, and the sibling checks.
- The copilot check meets CG-1 ≥ 7/8 and CG-2 = 4/4, or reports the miss.
- `health.yml` runs successfully on manual dispatch.

**Human:** review the verification table, especially corrections.

**Outcome (2026-12-06).** Done; merged as PR #12. `health.yml` passed on manual dispatch (0 stale claims, 0 missing quotes). The repository allows squash merges only, so tags `eval/answer-key-2026-12-06` and `eval/heldout-2026-12-06` keep the answer-key commit and the evaluated commit reachable, showing the key came first. Spend **$12.08 against ~$7.40 (+63%)**. Runs cost ~$0.75 per app against $0.45 planned; the maintainer approved the overrun before the held-out run. Total $21.19 of $25.

| Check | Result |
|---|---|
| Held-out gates ([report](eval-results/2026-12-06-heldout.md)) | LE-1 **7/8**, LE-3 median 114 s, LE-4–6 met. **LE-2 missed: 1** invented number (Xero). Diagnosed and fixed per eval.md §4.6; no second run (budget). |
| Held-out judged | LE-7 19/22 (target 20; three hedged "unknown" where the key says No), LE-8 0, LE-9 83 %. |
| Development set ([report](eval-results/2026-12-06-dev.md)) | Automatic gates met; LE-2 1 (Spotify "10-day", found by hand). |
| Verification ([verification.md](verification.md)) | VS-2 0 (gate met); VS-1 5; VS-4 89 % (target 95 %, missed). 66 library corrections. Shopify rewrote its authorization docs after the guide was written. |
| Copilot ([report](eval-results/2026-12-06-copilot.md)) | CG-1 5/8 strict (rubric listed one copy of repeated facts), 8/8 judged; CG-2 4/4; CG-3 2/3. |

Deviations:
- Added `pnpm check-quotes` (re-fetches every cited quote) for the sibling checks and the health job; it found the Shopify and vendor-blog drift.
- The self-check now ends with a code pass on numbers (`hedgeUnsupportedNumbers`): re-quote from a note on a cited page, else hedge. The quantity detector reads hyphenated and spelled-out numbers.
- The pipeline returns the guide as drafted for LE-13; the dev run's before/after counts predate this and are marked invalid.
- `review-library` keeps every review note and never moves `lastChecked` back.

### M9 · Hardening and submission (1.5 h, ~$4.50)

**Tasks**
1. `app/how-it-was-built/page.tsx` per the [architecture §15](architecture.md#15-demo-and-reviewer-setup) contract (process, hypotheses, hands-on evidence, verification table, eval results), rendered from the docs and data.
2. `README.md` per the README contract (short): what it is, live link, 60-second tour, setup (three run modes), key decisions (links), limitations (A33 scope risk, untested enterprise gates, docs-only providers, Reddit gap), verification summary.
3. `docs/demo.md` and rehearsal: run the development set and a few likely requests, never the held-out set (A35, eval.md E1). Rehearsal output is used only for tuning and is deleted before submission. Pre-flight checklist.
4. Security pass:
   - gitleaks over the full history;
   - `.env*` never committed;
   - SSRF tests green;
   - dependency audit (`pnpm audit`, high and above resolved);
   - headers (`X-Content-Type-Options`, `Referrer-Policy`).
5. Quality pass: Lighthouse (performance, accessibility ≥ 90/95) on home and guide pages; a cold-read check of one guide by someone not involved (product §15).
6. Final docs sync: architecture §18 open questions updated with their outcomes; docs index statuses; CLAUDE.md (workspace) status.
7. Make the repository public (maintainer); apply branch protection on `main` (deferred from M1); verify the production link; submit.

**AC**
- A fresh clone runs in read-only mode with two commands, and in local-generation mode with one key.
- The production URL serves all five library guides and generates a live guide for an app not in the library.
- README fits on about two screens.
- Every link in the README and docs resolves.

**Outcome (done, 2026-12-09).** Tasks 1–6 were done in the M9 pull request (2026-12-06). Task 7 and the cold read finished on 2026-12-09:

- Cold read of one guide by someone not involved: done.
- Full-history secret scan (gitleaks in `ci.yml` on `main`): no leaks found.
- Production check: home, the four tested guides, generated guides (Airtable, HubSpot), Markdown, `llms.txt`, `/api/health` and the demo video (`/demo.mp4`, plays at 1440×900) all return 200; every README and deck link resolves signed out.
- Repository made public; branch protection on `main`: pull request required, `ci` check required (branch up to date), linear history, no force-push or deletion.

The library ended as four tested guides (A36 onward), not the five planned.

| Check | Result |
|---|---|
| "How this was built" | `/how-it-was-built`, read from `docs/` when prerendered (decision log, hypotheses, 21 hands-on findings with screenshots, verification, held-out and copilot results); tested so a doc edit can't break it silently. |
| README and runbook | README rewritten to the contract; `docs/demo.md` written. Rehearsal: the development-set runs (in-memory store), so production holds no rehearsal guides. |
| Security | No `.env` file ever committed (only `.env.example`); `pnpm audit`: no known vulnerabilities; SSRF tests pass; `X-Content-Type-Options` and `Referrer-Policy` on every response. Full-history secret scan: CI gained a manual trigger, on which gitleaks scans all history; run after merge. |
| Lighthouse (local production build, mobile) | Home 96 / 100 / 100 / 100, How this was built 94 / 100 / 100 / 100 (performance / accessibility / best practices / SEO). Guide pages: performance **81–87, under the 90 target** (desktop 99); hydrating ~3,000 elements on a throttled CPU delays the guide text. SEO 90 because Next streams metadata into the body on dynamic pages. Recorded as known; not restructured this late. |
| Links | 262 relative links and anchors resolve. Links to the repository and the new page resolve once the repository is public and the page is deployed. |
| Docs sync | Architecture Q3 (open, untested) and Q5 (partly settled) recorded; docs index statuses updated. |

---

### M10 · Timeline guide prototype, Gmail (lab, after submission scope)

**Context.** A redesign brief asked for one end-to-end timeline per guide, an interactive system diagram, generated grunt work, and no Composio content. It is tried on a copy of the Gmail guide before any wider change. Design and results: [`guide-format.md`](guide-format.md).

**Tasks**
1. `lab-1` schema (`lib/schema/guide-v2.ts`), path logic (`lib/lab/path.ts`) and templates (`lib/lab/templates.ts`).
2. `/lab/gmail` (noindex, not linked): path picker, totals, calendar bar, swimlane diagram, timeline, inputs and artifacts.
3. Builder `scripts/lab/build-gmail.mjs`, which reuses library claims and excludes Composio.
4. Hands-on run with Claude in Chrome. The maintainer does the policy, account, secret and Allow. Run the generated code in all three languages, then shut the project down.
5. Fold the findings into the guide; walk the page against the brief.

**AC**
- `data/library/` and the guide routes are unchanged.
- The lab data contains no "composio".
- Every media file exists.
- Totals are computed per path.
- The page renders without media.
- The generated code works end to end.

**Outcome (2026-12-06, branch `lab-gmail-redesign`).** All tasks done. 27 steps, 72 claims, 17 screenshots and 4 GIFs. TypeScript, Python and curl each completed the exchange, refresh and first call (LG11). Revocation was not confirmed (LG13). Tests: 313. Spend $0 (no model runs). Replication to the other guides waits on the maintainer's review.

**Round 2 (2026-12-06), after review.** Added the copilot (paid fallback behind a free pitfall match), "On this page", collapsing steps with "Did it work?", the share menu with the agent runbook, the MCP tool `get_setup_tasks`, and an any-agent hand-off. Error lookup is hidden on `/lab`. The v1 copilot loop is now a shared core (`runLoop`), with v1 behaviour unchanged. Tests: 337. One paid copilot check on the preview (three model calls, grounded answer with five citations, opened the step, filled the pilot brief): about $0.08, estimated from the copilot's per-turn usage. Details: [`guide-format.md` §2a](guide-format.md#2a-round-2-review-feedback-2026-12-06).

**Round 3 (2026-12-06).** Closable side panels (copilot closed by default); the title and intro rewritten for the developer; "Prototype" replaced by the date the guide was last checked; sections renamed and explained; step cards on the map (hover after a pause, or click to pin) with the key always shown; "Have these ready" answers in place; details fold once filled. Tests: 344. No model spend. [`guide-format.md` §2b](guide-format.md#2b-round-3-a-calmer-page-for-a-tired-reader-2026-12-06). **Round 4:** the header becomes a line above the title, the title, a one-line tagline, three actions (copy, hand to your agent, ask), three figures for your answers, and what you need ([§2c](guide-format.md#2c-round-4-a-header-you-take-in-at-a-glance-2026-12-06)).

---

### M11 · Timeline format becomes the library format

**Context.** M10 was approved after four review rounds. The user asked for it to replace the v1 Gmail guide, and for the other four library guides to follow. Copilot and live-agent changes wait.

**Stages**
1. **A: Gmail on `/guides/gmail`.** Routing, `.md`, link preview, MCP `get_guide`, error lookup and health checks read the timeline guide; `/lab/*` redirects; the v1 guide stays as the earlier version (A36).
2. **B: generalise the format** (`lab-2`): questions, rating, inputs, OAuth code and drafts come from each guide's data. Gmail must stay identical (answer-parity and code-snapshot tests).
3. **C: GitHub, Notion, Shopify** with fresh hands-on runs (the user does logins, terms, the secret and Allow; nothing published or submitted); **Outlook** from desk research, labelled as such. One PR per guide, reviewed by the user before merge.

**AC**
- No Composio text in timeline guides.
- Every pitfall's claim IDs exist; every answer combination has at least one step.
- The generated code runs unchanged in each hands-on session.
- No model spend.

**Outcome.** Stage A done ([guide-format.md §2d](guide-format.md#2d-gmail-becomes-the-main-guide-2026-12-06)). Stage B done: `lab-2` schema; Gmail identical to the golden file for 42 answer combinations, its code and its drafts ([§2e](guide-format.md#2e-the-format-is-no-longer-google-shaped-lab-2-2026-12-06)). Stage C, GitHub: hands-on LGH1–LGH11, 12 steps and 51 claims ([§2f](guide-format.md#2f-github-the-second-timeline-guide-2026-12-06)). Notion: hands-on LNO1–LNO12, 13 steps and 49 claims ([§2g](guide-format.md#2g-notion-the-third-timeline-guide-2026-12-06)). Shopify replaces Outlook as the fourth guide: hands-on LSH1–LSH14, 17 steps and 54 claims ([§2h](guide-format.md#2h-shopify-the-fourth-timeline-guide-2026-12-06)); Outlook stays in the earlier format, unlisted.

## 6. Budget and usage ledger

**Allocation** (Anthropic API; prices from architecture [§5.4](architecture.md#54-deadline-latency-and-cost)):

| Item | Runs | Est. per run | Est. total |
|---|---|---|---|
| M3 development runs + fixture recording | ~8 | $0.45 | $3.60 |
| M4 rendering checks | ~2 | $0.45 | $0.90 |
| M5 library generation (incl. one re-run) | ~8 | $0.45 | $3.60 |
| M6 copilot development + research follow-ups | ~40 turns + ~6 follow-ups | $0.01 / $0.08 | $0.90 |
| M7 MCP generate test | ~1 | $0.45 | $0.45 |
| M8 development-set runs (tuning) | ~8 | $0.45 | $3.60 |
| M8 held-out evaluation (once, per eval.md E3) | 8 | $0.45 | $3.60 |
| M8 copilot grounding check | 15 turns | $0.013 | $0.20 |
| M8 verification (no model calls; manual and fetch) | — | — | $0 |
| M9 rehearsal | ~10 | $0.45 | $4.50 |
| Unplanned / tuning | | | $1.15 |
| Reserve | | | $2.50 |
| **Total** | | | **$25.00** (planned $21.35 + tuning $1.15 + reserve $2.50) |

**Ledger rules.**
- Every script and local run records usage to `.ledger/usage.jsonl`: timestamp, milestone, purpose, model, tokens, estimated cost.
- `pnpm ledger` prints spend by milestone and the remainder.
- `assertBudget()` refuses any run whose estimate exceeds the remaining budget; an override needs an explicit `--allow-over-budget` flag, used only after the maintainer agrees.
- Each pull request reports the milestone's spend.
- If actual cost per run deviates by > 30 % from $0.45 after M3, this table is re-planned in the M3 pull request.

**M3 outcome and re-plan (decided 2026-12-05: self-check effort lowered to `medium`).** Measured on four live runs (ledger, 2026-12-05):

| Run | Time | Cost | Note |
|---|---|---|---|
| Asana (final pipeline before the self-check fix) | 215 s | $0.88 | Self-check sent all notes to every chunk |
| GitHub | 114 s | $0.60 | After the fix |
| Gmail | 137 s | $0.74 | After the fix |
| OpenWeatherMap (not OAuth 2.0) | 15 s | $0.04 | Resolve only |

A full guide costs **~$0.70**, not $0.45: about 55 % more, mostly the Opus self-check (~$0.20–0.30) and research with fetched pages (~$0.25). M3 spent **$3.52** of its $3.60, including $0.24 for a call the first ledger version missed. That left **$21.48**, against ~$27 if the remaining runs keep their planned counts at $0.70. Option considered and **not** chosen (cut run counts, keep `high`):

| Item | Was | Proposed | Est. total |
|---|---|---|---|
| M4 rendering checks | 2 live runs | Recorded fixtures only | $0 |
| M5 library generation | 8 runs | 8 runs | $5.60 |
| M6 copilot | — | unchanged | $0.90 |
| M7 MCP generate test | 1 run | 1 run | $0.70 |
| M8 development-set runs | 8 | 6 (M5's runs also exercise tuning) | $4.20 |
| M8 held-out evaluation | 8 | 8 (unchanged: the gate) | $5.60 |
| M8 copilot grounding | 15 turns | unchanged | $0.20 |
| M9 rehearsal | 10 | 4 | $2.80 |
| Reserve | | | $1.48 |
| **Total from here** | | | **$21.48** |

**Decision:** lower the self-check effort from `high` to `medium` (A3 updated) and keep the original run counts, at an estimated ~$0.55 per guide. Trade-off accepted: a shallower check per claim. The rule pass, the claim-level verdicts and the A13 application are unchanged, and the held-out evaluation (M8) measures whether accuracy holds; if confident-wrong claims appear there, `high` is restored for the library and evaluation runs. The new per-run figure is re-measured on the first M4/M5 runs.

**Deployed-run metering (2026-12-06).** Runs on Vercel are not in the local ledger. Each run now logs one `run.summary` JSON line (cost, tokens, calls, stage timings) to the function logs; deployed spend is added to the ledger from those lines. The first deployed run (Calendly, dev set, preview verification) predates the log and is entered as a $0.55 estimate.

**Review round (2026-12-07).** Re-recorded the GitHub and Gmail fixtures after the exact-label (g1) and forum (h) changes: $0.73 + $0.84 = $1.56. Local ledger total $25.48 of $35 (budget raised by the user). Gmail now cites 11 dated developer reports; GitHub's console labels appear quoted in the action text ("Click "New OAuth App""), not as separate paths.

---

## 7. Definition of done

A milestone is done when all of the following hold:
1. Every acceptance criterion in its section passes, and the pull request lists them as checked.
2. CI is green: typecheck, lint, format, tests, guide validation, build, secret scan.
3. The preview deployment works for the milestone's features; read-only mode still works without secrets.
4. New public functions in `lib/` have tests; rules and schema keep ≥ 90 % line coverage.
5. Documents affected by the change are updated in the same pull request (architecture deviations recorded in §1).
6. No new claim appears in data or docs without an evidence tag.
7. Spend is within the milestone's allocation, or the deviation is explained.
8. The maintainer has approved.

---

## 8. Risks

| Risk | Likelihood / impact | Mitigation | Owner |
|---|---|---|---|
| Total scope exceeds ~21 h | High / medium | Core-first order; overrun rule (IP5); shippable checkpoints after M4 and M5 | both |
| Live latency > 2 min | Medium / medium | Per-stage timing in M3; parallel stages; tool-use caps; deadline handling | Claude Code |
| Spend exceeds $25 | Medium / medium | Ledger hard stop; fixtures in CI; re-plan after M3 | Claude Code |
| Web search returns thin results for niche apps | Medium / medium | Official-first with explicit `?`; measured in M8 | Claude Code |
| Composio pages or slugs change | Low / low | Snapshot with date; health job | Claude Code |
| MCP library immaturity on Vercel | Medium / low | Choose in M7 after checking docs; MCP is outside the critical path | Claude Code |
| Personal data in screenshots | Low / high | Redaction + maintainer approval (IP14) | maintainer |
| A secret committed | Low / high | gitleaks in CI; `.env*` ignored; full-history scan before going public | both |
| Stacked branches drift | Medium / low | Rebase after each merge; small pull requests | Claude Code |

---

## 9. Open questions: where they are resolved

| Q (architecture §18) | Resolved in | Outcome recorded in |
|---|---|---|
| Q1 Composio toolkit metadata API | M5 | Settled: key-free docs pages instead; metadata API not used (architecture §15) |
| Q2 v1 vs. v3 callback per library toolkit | M5 | Resolved: v3 recommended, v1 legacy and shown on all five toolkit pages (architecture §15) |
| Q3 Google brand verification with a forwarder | Not resolved (needs an owned domain) | stays `?` in the Gmail guide |
| Q4 MCP route-handler library | M7 (resolved) | architecture §18 |
| Q5 Security assessment for agents running through Composio's backend | M5 (official sources); else stays `I`/`?` | Gmail guide; architecture §18 |

---

## 10. Traceability: decisions to milestones

| Decisions | Milestone |
|---|---|
| A1, A16, A17, A19 | M1 |
| A4, A10 (store and limits) | M1 (+ wired in M3, M4, M6) |
| A7, A22, A24, A34 (schema fields), INV-1 to INV-9 | M2 |
| A2, A3, A8, A12, A13, A15, A21, A31 (sources policy) | M3 |
| A5, A9, A23, A25, A26, A27, A29 (basic share) | M4 |
| A6, A11, A14, A28, A31 (Composio metadata) | M5 |
| A20, A32 | M6 |
| A29 (full menu), A30 | M7 |
| A16 (eval, health workflows) | M8 |
| A33, A35 | M9 (and the overrun rule throughout) |
| A18 | All (prompts in code with responsibility headers) |
