# Evaluation plan

> **Status:** Accepted · **Last updated:** 2026-12-05 · **Owner:** project maintainer
>
> **Summary.** This document defines how oauth-guide shows that it works. Accuracy is the gate and coverage comes second ([product.md §15](product.md#15-measurement)). There are four evaluations:
> 1. **Verification sample:** about 50 claims drawn from the five library guides, each checked against a hands-on test or by re-reading the primary source.
> 2. **Live-agent evaluation:** eight apps the agent was never tuned on, scored against an answer key frozen before any run.
> 3. **Copilot grounding check.**
> 4. **Cold read:** one guide read by a person not involved in the project.
>
> For each evaluation, this document fixes the sampling, the metrics (unit, threshold, gating or reported), the grading procedure, the files results land in, and what happens when a threshold is missed. Results are published in `verification.md`, `eval-results/` and on the "How this was built" page, including the failures.

---

## Contents

- [1. Principles](#1-principles)
- [2. Definitions](#2-definitions)
- [3. Verification sample](#3-verification-sample)
- [4. Live-agent evaluation](#4-live-agent-evaluation)
- [5. Copilot grounding check](#5-copilot-grounding-check)
- [6. Cold read](#6-cold-read)
- [7. Automated checks in CI](#7-automated-checks-in-ci)
- [8. Schedule, budget and roles](#8-schedule-budget-and-roles)
- [9. Reporting](#9-reporting)
- [10. Threats to validity](#10-threats-to-validity)
- [11. After launch](#11-after-launch)
- [12. Agent v2 evaluation](#12-agent-v2-evaluation)

---

## 1. Principles

| # | Principle | Consequence |
|---|---|---|
| E1 | **Tune on one set, score on another.** | The live evaluation uses a **held-out set** never used for prompt or rule tuning. Tuning and demo rehearsal use a separate **development set**. |
| E2 | **Write the answer key before seeing outputs.** | The answer key is committed before the first held-out run; its commit hash is recorded in the report. |
| E3 | **Run the held-out set once.** | One scored run per app. A re-run is allowed only for an infrastructure failure (API 5xx, deployment error), never because the output was poor; every re-run is listed. |
| E4 | **Report everything.** | Misses, corrections and unverifiable claims are published, not just the pass rate. |
| E5 | **Confident errors are what matter most.** | The primary accuracy metric counts wrong claims that were *presented as reliable*; an honest `?` is not an error. |
| E6 | **Measure the self-check, not just the output.** | Pre- and post-self-check counts are both recorded, so the effect of the self-check is visible. |

---

## 2. Definitions

| Term | Definition |
|---|---|
| **Confident claim** | A claim tagged `T`, `T-probe`, `S` or `R` whose `check.status` is `confirmed` or `corrected`. These are shown without a warning. |
| **Hedged claim** | A claim tagged `I` or `?`, or with `check.status` `downgraded` or `unknown`. Shown with a warning. |
| **Material error** | A claim that is false in a way that would change what a developer does or expects: whether review is needed, which stage it applies to, a wait or cost off by more than its stated range, a wrong step order, a wrong value (URL, scope, setting), a wrong account requirement. |
| **Wording issue** | Imprecise but not materially false (e.g. "a few days" where the source says "3–5 business days"). Recorded as "verified with note". |
| **Confident-wrong** | A confident claim with a material error. **The accuracy guardrail.** |
| **Invented number** | A number (duration, cost, count, limit) in a claim that appears neither in the cited quote nor in the claim's `basis` source, and is not tagged `?`. |
| **Invented URL** | A source URL that did not appear in the run's search, fetch or probe results (INV-4). |
| **Pattern** | P1–P6 or `NOT_OAUTH2`, as defined in [product.md §4](product.md#4-developer-journey-state-network). |
| **Primary source** | The provider's own documentation, policy or console page, or a hands-on log entry with a screenshot. |

---

## 3. Verification sample

**Goal:** show that the library guides are accurate, and publish what was corrected or couldn't be verified (G6).

### 3.1 Sample

- **Population:** every claim in the five committed library guides (`data/library/*.json`) after the M5 review.
- **Size:** 10 claims per guide, 50 in total.
- **Strata per guide.** Strata follow product.md §15. "Steps" and "time" take two claims each, because those are where the hands-on tests found most errors.

| Stratum | Guide sections | Claims per guide |
|---|---|---|
| Path / verdict | `verdict` (review required, trigger, difficulty inputs) | 2 |
| Time | `verdict.effort`, `verdict.wait`, step `estTime` | 2 |
| Cost | `verdict.cost`, `afterApproval` costs | 1 |
| Steps | `steps` (values, order, owner) | 2 |
| End-user screen | `usersSee` | 1 |
| Composio wiring | `composio`, `needOwnApp` | 1 |
| Blockers and errors | `blockers` | 1 |
| **Total** | | **10** |

- **Selection:** `scripts/sample-claims.ts` draws randomly within each stratum with a fixed, published seed (`20261205`), so anyone can reproduce the sample.
  - If a stratum has fewer claims than its quota, the shortfall moves to "Steps", then "Path / verdict".
  - Hedged claims are eligible: the check then asks whether the hedge was justified.
- **Corrections from the M5 library review** (`docs/evidence/library-corrections.md`) are listed separately and are **not** part of the sample. The sample measures the guides as published.

### 3.2 How each claim is checked

| Claim tag | Method | Evidence recorded |
|---|---|---|
| `T` | Compare with the hands-on log entry and screenshot it cites. | Log section / screenshot ID |
| `S` | Re-open the cited official page; confirm the quote is present and supports the claim; check the page's last-updated date where shown. | URL, date checked, quote |
| `R` | Re-open the reported source; look for an official source that confirms or contradicts it (one search). | URLs |
| `I`, `?` | Check whether a source now settles it; if not, confirm the hedge is still justified. | URL or "no source found" |

The checker works from the claim and its sources only. The checker does not look at the guide's verdict while checking a single claim, so that one result doesn't bias the next.

### 3.3 Outcomes

| Outcome | When |
|---|---|
| **Verified** | The claim matches the source. |
| **Verified with note** | Matches, with a wording issue; the note says what to tighten. |
| **Corrected** | A material error. The library claim is fixed in the same pull request, and the row records before, after and source. |
| **Unverifiable** | No primary source can confirm or refute it (e.g. reported waits). The claim must already be hedged; if it was confident, it is re-tagged `?`, and the row counts as confident-wrong if the hedge was missing. |

Every corrected or confident-but-unverifiable claim triggers a **sibling check**: the same kind of claim in the other library guides (e.g. every "wait" claim) is re-checked, and the results are listed under the row.

### 3.4 Metrics and thresholds

| ID | Metric | Unit | Threshold | Gating? |
|---|---|---|---|---|
| VS-1 | Confident-wrong claims found in the sample | count | reported as found | Reported |
| VS-2 | Confident-wrong claims **remaining** in the library after corrections and sibling checks | count | **0** | **Gate** |
| VS-3 | Share of claims verified (incl. with note) / corrected / unverifiable | % of 50 | — | Reported |
| VS-4 | Share of confident claims in the sample that were correct | % | ≥ 95 % | Reported (target) |
| VS-5 | Unverifiable claims that were not hedged | count | 0 after fixes | Gate (part of VS-2) |

### 3.5 Records

`docs/verification.md`, one row per claim:

| Column | Content |
|---|---|
| # | 1–50 |
| Guide · stratum · claim ID | e.g. `gmail · time · verdict.public.wait` |
| Claim (as published) | Text and tag |
| Method | Hands-on / re-read source / search |
| Evidence | Log reference or URL + date |
| Outcome | Verified / verified with note / corrected / unverifiable |
| Note | What was wrong or why it can't be verified; before → after for corrections |

The file ends with totals for VS-1 to VS-5, the sibling-check results, and the list of library commits that applied corrections.

---

## 4. Live-agent evaluation

**Goal:** show that the agent produces a correct, sourced, honest guide for an app it has never seen, within about two minutes (G4, G7).

### 4.1 App sets

| Set | Apps | Used for |
|---|---|---|
| **Held-out (scored)** | Atlassian (Jira), Slack, HubSpot, Salesforce, Xero, Zoom, Dropbox, Linear | The reported score. Never used for tuning or rehearsal. |
| **Development (tuning)** | Asana, Calendly, Spotify, Discord, Box, Pipedrive, Figma, Intercom | Prompt and rule tuning (M3–M8) and demo rehearsal (M9). |
| **Library (seen)** | Gmail, GitHub, Notion, Outlook, Shopify | Not part of the live evaluation (their guides are reviewed with evidence packs). |

The held-out set is the one named in product.md §15. It was chosen to span patterns: marketplace-style review, enterprise admin consent, partner gates, connection caps, self-serve. The development set is chosen to be similar but disjoint.

**Fixed inputs:** every app is run with an empty "Tailor it" (defaults: public audience, typical agent use), on the production deployment, with the cache bypassed.

### 4.2 Answer key

Before the first held-out run, Claude Code writes `docs/eval-results/answer-key.md` from **official sources only**. The maintainer spot-checks it, and it is committed. Per app it records:

| Field | Example of what is recorded |
|---|---|
| Product assumed | "Jira Cloud platform REST API" |
| Auth type and pattern | OAuth 2.0 · P{n}, with the pattern's defining fact |
| Review per stage | testing / private / public: required? which review (name)? |
| Account prerequisites | e.g. "developer account", "partner programme", "organisation" |
| Published waits | value + URL, or "not published" |
| Fees | value + URL, or "none found" |
| Admin consent in customer orgs | yes / no / conditional + URL |
| Composio managed app | from the snapshot, with its date |
| Two or three must-mention facts | the facts a developer would be hurt by not knowing, each with URL |

Each field carries its source URL. If the answer key itself is uncertain on a field, the field is marked `?` and excluded from scoring; the exclusion is listed in the report.

### 4.3 Metrics

Metrics are computed per app, then aggregated. Automatic metrics come from `scripts/run-eval.ts`; judged metrics are scored by the grader against the answer key using the rubric in §4.4.

| ID | Metric | How measured | Unit | Threshold | Gating? |
|---|---|---|---|---|---|
| LE-1 | Pattern correct | Judged: guide `pattern` vs. answer key | apps | **≥ 7 / 8** | **Gate** |
| LE-2 | Invented numbers in the final guide | Automatic candidate list (numbers not found in quote or basis), each confirmed by the grader | count | **0** | **Gate** |
| LE-3 | Time to full guide | Automatic: `run.started` → `run.done` | seconds | **median ≤ 120 s**; max ≤ 280 s | **Gate** (median) |
| LE-4 | Official source cited | Automatic: ≥ 1 `S` claim from the provider's official domain in the verdict and in steps | apps | 8 / 8 | Gate |
| LE-5 | Audience branches present | Automatic: INV-5 (testing, private, public each with `reviewRequired` and `trigger`) | apps | 8 / 8 | Gate |
| LE-6 | Invented URLs | Automatic: INV-4 | count | 0 | Gate |
| LE-7 | Review-required correct per stage | Judged vs. answer key | stage verdicts (24) | ≥ 22 / 24 | Reported (target) |
| LE-8 | Confident-wrong in verdict and must-mention facts | Judged | count | 0 | Reported (target) |
| LE-9 | Must-mention facts covered | Judged: fact present (any tag) | % | ≥ 80 % | Reported |
| LE-10 | Time to first section | Automatic: first `section.ready` | seconds | median ≤ 70 s | Reported |
| LE-11 | Cost per guide | Automatic: tokens × list price | USD | median ≤ $0.60 | Reported |
| LE-12 | Partial guides | Automatic: `meta.partial` | apps | 0 | Reported |
| LE-13 | Self-check effect | Automatic: invented numbers and unsupported claims before vs. after P4; downgraded and corrected counts | counts | — | Reported |

**Why these gates.** LE-1 to LE-3 are the commitments in product.md §15. LE-4 to LE-6 are invariants that a passing system should never break, so a single failure is a defect to fix, not a statistic.

### 4.4 Grading rubric

| Metric | Correct when… | Not correct when… |
|---|---|---|
| LE-1 pattern | Same pattern as the key; for a provider whose key lists two patterns by audience (e.g. P5/P6), either matches and the other appears as a branch. | Different pattern, or `NOT_OAUTH2` for an OAuth app. |
| LE-7 review per stage | Same yes/no as the key **and** the same review is named when yes. | Wrong yes/no, or "yes" naming the wrong process. |
| LE-8 confident-wrong | — | Any confident verdict claim or must-mention fact contradicting the key (material error, §2). |
| LE-9 must-mention | The fact is stated with the correct meaning (any tag). | Missing or wrong. |
| LE-2 invented number | — | A confirmed candidate: the number is in neither the quote nor the basis source, and the claim is not tagged `?`. Rounding of a sourced number (e.g. 42 days ↔ 6 weeks) is not invented. |

**Grader.** Claude Code grades each guide against the key, citing the guide claim ID and key field for each judgement. The maintainer reviews every judgement where the outcome is "not correct" and a random 25 % of the "correct" ones. Disagreements are resolved by re-reading the source, and the decision is recorded.

### 4.5 Procedure

1. Freeze the code: the evaluated commit hash is recorded; no prompt or rule changes during the run.
2. Commit the answer key (E2).
3. Run `pnpm eval --set heldout` (or `eval.yml` with `set=heldout`) against production with the cache bypassed. Apps run sequentially to avoid rate-limit interference.
4. The script writes `docs/eval-results/{date}-heldout.json` (raw per-app metrics, run IDs, guide versions) and a draft `{date}-heldout.md`.
5. Grade (§4.4); complete the Markdown report.
6. Open a pull request with the report; the maintainer reviews.

Development-set runs use the same script with `--set dev` and write `{date}-dev.*`. They can be repeated freely within budget.

### 4.6 If a gate is missed

The result is reported as missed: no re-run of the held-out set to improve the score (E3). Then:
1. Diagnose on the failing app's run log; reproduce the failure mode on a **development-set** app or a recorded fixture.
2. Fix and verify on the development set.
3. Optionally, run the held-out set a **second time**, reported as "after fixes" next to the first result, never replacing it. Budget permitting (§8).

---

## 5. Copilot grounding check

**Goal:** show that the copilot answers only from the guide and admits gaps (A20, A32).

| Item | Specification |
|---|---|
| Guide | The Gmail library guide (the richest guide). |
| Questions | 15, fixed in `tests/eval/copilot-questions.json` before the run: 8 covered by the guide, 4 not covered, 3 stage statements ("we submitted three weeks ago", "the reviewer asked for a video", "a customer's admin blocked it"). |
| Each question records | Expected behaviour: the claim IDs that should be cited; "not covered"; or the expected journey state. |
| CG-1 | Covered questions answered with at least one correct claim citation: **≥ 7 / 8** (gate). |
| CG-2 | Uncovered questions answered "not covered" with a research offer, with no facts from model knowledge: **4 / 4** (gate). |
| CG-3 | Stage statements mapped to the expected state: **≥ 2 / 3** (reported). |
| Cost | About $0.20 (15 turns). |
| Record | `docs/eval-results/{date}-copilot.md`. |

---

## 6. Cold read

**Goal:** show that a guide is useful without explanation (product.md §15).

| Item | Specification |
|---|---|
| Reader | One person not involved in building oauth-guide, ideally a developer. No name or identifying detail is published (role only). |
| Material | The production Gmail guide page; no briefing beyond "this is a guide to getting a Gmail OAuth app approved". |
| Time | 5 minutes of reading, then three questions. |
| Questions | (1) What would you do first? (2) Roughly how long until real users can connect, and why? (3) What could block you? |
| Pass | All three answers match the guide's verdict, its "Do this next" and at least one listed blocker. |
| Record | Answers paraphrased in `docs/eval-results/{date}-cold-read.md`, with what the reader found confusing. Every confusion becomes an issue, fixed or explicitly deferred. |

---

## 7. Automated checks in CI

These run on every push without model calls ([architecture §14](architecture.md#14-cicd)) and keep the evaluated properties from regressing between evaluations.

| Check | Protects |
|---|---|
| `validate-guides`: schema and INV-1 to INV-9 on every library guide | VS-2 (no unsourced confident claims), LE-5 |
| Replay tests on recorded runs: INV-4, number/basis rule, event order | LE-2, LE-6 |
| Difficulty and Do-this-next rule tables | Consistency of derived fields |
| Copilot grounding post-check unit tests | CG-1, CG-2 |
| Edge-case tests ([edge-cases.md](edge-cases.md), types U and R) | Failure behaviour |

---

## 8. Schedule, budget and roles

| Evaluation | Milestone | Runs | Est. Anthropic spend | Who |
|---|---|---|---|---|
| Development-set runs (tuning) | M3–M8 | ~8 | $3.60 | Claude Code |
| Answer key | M8 | — (official sources, manual reading) | $0 | Claude Code; maintainer spot-check |
| Held-out evaluation | M8 | 8 (+ re-runs for infrastructure failures only) | $3.60 | Claude Code; maintainer reviews grading |
| Optional "after fixes" held-out run | M8 | 8 | $3.60 from reserve, only with maintainer approval | Claude Code |
| Verification sample | M8 | — | $0 | Claude Code; maintainer reviews corrections |
| Copilot grounding check | M8 | 15 turns | $0.20 | Claude Code |
| Cold read | M9 | — | $0 | Maintainer recruits the reader |

The [implementation plan §6](implementation-plan.md#6-budget-and-usage-ledger) budget reflects these numbers. All spend goes through the usage ledger.

---

## 9. Reporting

| Where | Content |
|---|---|
| `docs/verification.md` | The 50-row table, totals VS-1 to VS-5, sibling checks, correction commits. |
| `docs/eval-results/answer-key.md` | The frozen key with sources; its commit hash. |
| `docs/eval-results/{date}-heldout.{md,json}` | Per-app table (all LE metrics), aggregates vs. thresholds, each "not correct" judgement with evidence, re-runs and their reasons, the evaluated commit, run IDs and guide permalinks. |
| `docs/eval-results/{date}-dev.{md,json}` | Development runs (for transparency; not the score). |
| `docs/eval-results/{date}-copilot.md`, `…-cold-read.md` | As specified above. |
| "How this was built" page | Headline numbers (VS-2, LE-1, LE-2, LE-3, CG-1/2, cold read) with links to the files above, including misses. |
| README | One-line verification summary with a link. |

The held-out report's per-app table has these columns: app · pattern (agent / key / ✓) · review per stage (3 × ✓/✗) · official source · invented numbers (pre/post self-check) · must-mention coverage · confident-wrong · time to first section / full guide · cost · partial · guide permalink.

---

## 10. Threats to validity

| Threat | Effect | Mitigation |
|---|---|---|
| Small samples (8 apps, 50 claims) | Wide uncertainty; a 7/8 result is consistent with a true rate well below 90 % | State sample sizes beside every number; claim "works on these apps", not a general rate |
| The same agent family writes the answer key, grades and built the system | Shared blind spots; lenient grading | Key from official sources only, with URLs; maintainer reviews all failures and 25 % of passes; key frozen before runs |
| The held-out apps are popular, so well documented | Overstates performance on obscure apps | Report this; dev set includes less-documented apps; failure modes for thin docs are tested in replay (EC-C01) |
| Web content changes between key and run | Spurious misses | Key and runs on the same day; disagreements re-checked against the live source with date |
| Provider policy changes after evaluation | Results age | Every result dated; health job flags stale claims |
| Verification by re-reading the same sources the agent used | Confirms quoting, not truth | Prefer hands-on evidence where it exists; sibling checks; reported sources checked against an official source |
| Cold read with one person | Anecdotal | Presented as a usability check, not a measurement |

---

## 11. After launch

These are not measured in this project. They are the metrics that would continue the evaluation if oauth-guide ran inside Composio ([product.md §15](product.md#15-measurement)):
- **North star, path accuracy:** the share of "Did this match your experience?" answers that are yes, per stage and per toolkit (A27).
- **Supply health:** % of BYO OAuth toolkits with a guide checked in the last 90 days (`health.yml`).
- **Correction rate** per guide version, and confident-wrong reports.
- **Product:** guide view → auth config created → first non-developer connected account, per toolkit.

---

## 12. Agent v2 evaluation

Added 2026-12-07 for the agent upgrade (A42: owners, measured priors, docs map, developer threads, follow-up research, related products, live feed). It keeps §4's rules (key frozen before runs, one scored run, misses reported) and adds what §4 didn't measure: how close a generated guide comes to a tested one.

### 12.1 Sets

| Set | Apps | Key | Used for |
|---|---|---|---|
| **Gold** | GitHub, Gmail, Notion, Shopify | Our tested guides (`data/lab/*.json`), already committed | How close a fresh run comes to a guide we tested by hand. Run once, after tuning. |
| **Held-out 2** | Google Drive, Microsoft OneDrive, Confluence, Zendesk, Stripe Connect, Airtable, X (Twitter) API, QuickBooks Online | `docs/eval-results/answer-key-2.md`, from official sources, committed before any run | Accuracy on apps never run before. Run once. Drive and OneDrive also test related-product reuse (EC-Q13). |
| **Development** | §4.1's development set | none | Tuning, at most 6 runs. |

Outlook is not in held-out 2: it has an evidence pack and an earlier guide here. §4's held-out apps have been run, so they are now seen.

### 12.2 Metrics

| ID | Metric | How measured | Threshold | Gate? |
|---|---|---|---|---|
| AE-1 | Pattern correct | Judged vs. key (§4.4) | ≥ 7 / 8 | **Gate** |
| AE-2 | Review per stage correct | Judged vs. key | ≥ 22 / 24 | Reported |
| AE-3 | Must-mention facts covered | Judged | ≥ 80 % | **Gate** |
| AE-4 | Confident-wrong (verdict, must-mention, step instructions) | Judged | 0 | **Gate** |
| AE-5 | Invented numbers and URLs | Automatic + graded (LE-2, LE-6) | 0 | **Gate** |
| AE-6 | Time to full guide | Automatic | median ≤ 180 s, max ≤ 280 s | **Gate** (median) |
| AE-7 | Work done by the developer's agent or the page | Automatic: share of steps owned by "Your agent" plus "Done for you" | median ≥ 25 % (tested guides: 32–45 %; old runs: 11–15 %) | Reported |
| AE-8 | Click-level detail | Automatic: console steps with a path, an Open link or an expected result | median ≥ 60 % | Reported |
| AE-9 | Times not guessed | Automatic: steps whose time is from a source or our measured runs | median ≥ 40 % | Reported |
| AE-10 | Cost per guide | Automatic | median ≤ $1.00 | Reported |
| GS-1 | Tested steps covered (gold) | Automatic match, confirmed by the grader | ≥ 70 % per app | **Gate** (3 of 4 apps) |
| GS-2 | Owner agrees on matched steps (gold) | Automatic | ≥ 70 % | Reported |
| GS-3 | Time within range on matched steps (gold) | Automatic: overlaps the tested range or within a factor of 2 | ≥ 70 % | Reported |
| GS-4 | Tested blockers found (gold) | Automatic match, confirmed | ≥ 50 % | Reported |

Baselines from the recorded runs (old prompt, today's converter): GitHub GS-1 25 %, Gmail 52 %; AE-7 12 % and 15 %.

### 12.3 Procedure

1. Write `answer-key-2.md` from official pages; commit it (E2).
2. Development runs (`pnpm eval --set dev --apps …`), at most 6, then freeze the code.
3. `pnpm eval --set gold`, then `pnpm eval --set heldout2`: in-process, storage in memory (never production), one app at a time.
4. Grade against the key and confirm the gold matches; write `{date}-gold.md` and `{date}-heldout2.md`.
5. Budget: final API budget $55 (maintainer, 2026-12-07); runs stop at the ledger limit.

