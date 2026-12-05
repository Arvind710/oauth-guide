# Product: the path to an approvable OAuth app

> **Status:** Accepted · **Last updated:** 2026-12-05 · **Owner:** project maintainer
>
> **Summary.** Developers building AI agents can't predict the path from "my users need to connect App X" to a provider OAuth app those users can actually connect to: whether review applies, how long it takes, what it costs, and what will block it. This document works through that problem in 16 steps: context, goal, metric, journey, KPI tree, prioritisation, segments, ideal behaviour, hypotheses, hands-on tests, insights, problem statement, solution choice, specification, measurement, and risks. Every step ends in a **Decision / output** box. Those boxes are the contract for [`architecture.md`](architecture.md) and the other engineering documents.

**Evidence tags** (used on every non-obvious claim):

| Tag | Meaning |
|---|---|
| **[S]** | Sourced: an official provider or Composio page. |
| **[R]** | Reported: a third-party blog, forum or vendor page. Directional, not authoritative. |
| **[T]** | Tested: observed in our own hands-on attempt on 2026-12-05. |
| **[I]** | Inferred: reasoning from the evidence. |
| **[?]** | Unverified or conflicting. |
| **[D]** | First-hand developer report: forum post, issue, Q&A (IDs DR1–DR13, distinct from KPI leaves D1–D2). |

Source IDs (S1–S14, R1–R5, DR1–DR13, and hands-on GC/GH/N/M items; GC = Google console, distinct from goals G1–G9) resolve in the [Sources appendix](#appendix-sources).

---

## Contents

- [0. Method](#0-method)
- [1. Context and implications](#1-context-and-implications)
- [2. Goal, scope, constraints](#2-goal-scope-constraints)
- [3. North-star metric](#3-north-star-metric)
- [4. Developer journey (state network)](#4-developer-journey-state-network)
- [5. KPI tree](#5-kpi-tree)
- [6. Prioritised outcome](#6-prioritised-outcome)
- [7. Segments](#7-segments)
- [8. Ideal behaviour](#8-ideal-behaviour)
- [9. Hypotheses](#9-hypotheses)
- [10. Hands-on tests](#10-hands-on-tests)
- [11. Insights, personas, jobs to be done](#11-insights-personas-jobs-to-be-done)
- [12. Problem statement](#12-problem-statement)
- [13. Solution options and choice](#13-solution-options-and-choice)
- [14. Solution specification](#14-solution-specification)
- [15. Measurement](#15-measurement)
- [16. Risks, trade-offs, go-to-market, next steps](#16-risks-trade-offs-go-to-market-next-steps)
- [Decision log](#decision-log)
- [Appendix: sources](#appendix-sources)

---

## 0. Method

The method is a standard 16-step product process. Three steps are adapted because there is no live product, no user base to interview and no traffic to A/B test:

| # | Step | Adaptation |
|---|---|---|
| 3 | Business metric | No metric was given; a north star is derived from the problem's wording. |
| 10 | User research | Interviews replaced by **hands-on setup attempts** on four providers (an agent drove the consoles; a human handled sign-in and terms) plus mining of public developer reports. |
| 13 | Prioritisation | Options scored against the problem's **success criteria** (below) and build effort, instead of RICE. |
| 15 | Experiment | A/B test replaced by a **verification sample** of guide claims and an **offline evaluation** of the guide-generating agent. |

**Success criteria** used for scoring in step 13: (A) understanding of the developer's problem, (B) quality of product decisions and scope, (C) usefulness of the guidance, (D) live generation for any app, (E) judgment about evidence, (F) thoughtful use of agents, (G) delivery.

---

## 1. Context and implications

**Question:** why does a provider OAuth app matter to an agent-integration platform, and what does that imply for the solution?

**Domain model** (stated once, used throughout):

| Entity | What it is | Cardinality |
|---|---|---|
| **Developer** | Builds an AI agent product. | — |
| **End user** | The developer's customer; owns an account at the provider. | many per developer |
| **Provider** | The app being connected (Google, Slack…). Sets the rules. | — |
| **OAuth app** (client) | The developer's product registered with the provider: client ID/secret, redirect URI, scopes, consent-screen brand. | one per developer per provider (often one per environment) |
| **Auth config** (Composio) | Where the OAuth app's credentials are stored in Composio. | one per OAuth app |
| **Connected account** (Composio) | One end user's grant (their tokens). | one per end user per provider |
| **Customer admin** | Admin of the end user's organisation; can block or approve the app. | per customer org |

**Key facts:**
- Agents are moving from chat to action. Every action needs an authorised connection, so connectivity is the bottleneck. [I]
- Usage of an integration platform follows tool calls, which follow connected accounts, which require a working OAuth app for that provider. [I]
- Of 687 OAuth toolkits on Composio, **139 have a Composio-managed OAuth app** and **548 are bring-your-own** [S1]. Managed apps let the developer skip the developer portal, credentials, redirect URIs **and app review** [S2].
- Even with a managed app, production pushes developers to their own app: branding on the consent screen, missing scopes, shared quotas, faster triggers, custom instances [S2]. Public issues show managed apps missing scopes (HubSpot sequences 403, Outlook To Do 401) [S3].
- **Composio's toolkit pages already contain provider-side setup steps**, with screenshots, for BYO toolkits (Pipedrive, Xero, Shopify) and for Gmail [S4]. They contain **no time estimates, no difficulty rating, no costs and no review timelines, and blockers appear only as error messages** [S4].
- Composio's docs give **two different callback URIs**: `/api/v1/auth-apps/add` on toolkit pages and `/api/v3/toolkits/auth/callback` on the white-labelling page [S4, S5]. A developer can register the wrong one: a toolkit-health issue. [I]

> **Decision / output 1**
> - Guides do **not** re-teach portal click-paths as their main value; those exist. Value = **predictability** (path, time, cost, blockers by audience and scope) + **evidence** + **agent/human split**, then a link to the official click-path.
> - Every guide carries a **Composio section**: is a managed app available, when to switch to your own, which callback URI to register (flagging the v1/v3 inconsistency).
> - Framing: this tool raises **effective supply**, the share of OAuth toolkits a developer can take to production predictably.

---

## 2. Goal, scope, constraints

**Problem:** before launch, a developer *may* need to create a provider OAuth app and get it approved. They cannot tell whether that takes an hour or weeks, how much work it is, or what will block approval.

**Goal:** help developers understand that path and make progress on it.

**Goals** (referenced as G1–G9 throughout the engineering docs):

| ID | Goal |
|---|---|
| G1 | Look up an app and get a guide they can **use and share** without further explanation. |
| G2 | Know **where to start, what to do next, effort and time** (including approval wait), **requirements and nuances**, and **how to proceed when blocked**. |
| G3 | Know **what an agent can do for them and where they must take over**. |
| G4 | Submit an app name or website and have an **agent investigate and generate a guide live**, including apps outside the library. |
| G5 | A few **varied** library apps with different setup challenges. |
| G6 | A **verification sample**: guidance checked against sources or setup attempts, with what was learned, corrected or couldn't be verified. |
| G7 | Agents **investigate and attempt** as much setup as practical, and their findings **shape** the guidance. |
| G8 | A working link, a source repository and a **short** README (setup, key decisions, limitations). No credentials. |
| G9 | A **focused scope**, with an explanation of why it addresses the developer's problem. |

| In scope | Out of scope / non-goals |
|---|---|
| OAuth 2.0 provider apps (authorization-code flow) | OAuth 1.0a, API-key and basic-auth apps (detected and noted) |
| Paths by **audience**: testing → private (own org) → public (any user) | Completing a real provider review |
| Provider review, verification, certification and **customer-admin approval** gates | Production infrastructure; usage analytics |
| A guide library of 5 varied apps + live generation for any app | All 100 guides |
| Agent investigation and *attempts*, up to the human-only points | Storing or handling anyone's client secrets |
| Composio wiring (auth config, callback URI, managed vs. own) | Provider-specific API usage beyond auth |

**Constraints:** 6–8 h build budget. No paid accounts. No completed approvals. No credentials in the repository. The live flow must handle an app chosen by someone else, on the spot.

> **Decision / output 2:** scope = *"Know your path to a production-ready OAuth app, by audience and scope, with evidence"*, for OAuth 2.0 providers, including customer-admin gates. Non-goals as listed.

---

## 3. North-star metric

The problem has two verbs, *understand* and *make progress*, and its pain is **uncertainty** ("an hour or… weeks", "what might block approval"). The integrations function owns supply and the health of supply, so the metric must be one the product can move directly.

| Candidate | Verdict | Reason |
|---|---|---|
| Time from "need App X" → first end user connected | Rejected | Dominated by provider review queues the product cannot change. |
| % of BYO toolkits reaching production | Rejected as north star | Presumes the BYO segment; not measurable here. |
| Guide coverage (count) | Rejected | Count without accuracy is vanity; supply must be healthy. |
| **Developers reach an approvable OAuth app without surprises** | **Chosen** | Maps to "understand" (predicted = actual) and "progress" (no wasted cycles); directly influenced by the product. |

**Operationalised:**
- *Path accuracy*: how far the developer's real path, effort, wait and blockers matched the guide.
- *First-submission approval rate* for those who submit.
- **Proxy measurable now: guide accuracy** on the verification sample, as % of claims verified / corrected / unverifiable.
- **Business link (stated, not measured):** fewer surprises → more developers reach production on their own app → more connected accounts → more tool calls.

> **Decision / output 3:** north star = *"No surprises on the path to an approvable OAuth app"*. Proxy = guide accuracy.

---

## 4. Developer journey (state network)

**Question:** what states does a developer pass through, where are the loops and dead ends, and who can act at each state?

```mermaid
flowchart TD
  S0[S0 Need: my users must connect App X] --> S1{S1 Composio-managed app available?}
  S1 -- yes --> S1a[S1a Connect with managed app]
  S1a --> S1b{Production needs: brand, scopes, quota, triggers?}
  S1b -- no --> S12
  S1b -- yes --> S2
  S1 -- no / BYO --> S2[S2 Decide audience + scopes]
  S2 --> S3["S3 Find portal, meet account prerequisites"]
  S3 -->|gate: partner programme, work account, paid tier| S3x[[Dead end / long detour]]
  S3 --> S4[S4 Register app: redirect URI, scopes, enable API]
  S4 --> S5[S5 Test connect: own account / test users]
  S5 --> S6{S6 Does my audience + scope need review?}
  S6 -- no --> S11
  S6 -- yes --> S7[S7 Prepare off-console assets]
  S7 --> S8[S8 Submit and wait]
  S8 --> S9{S9 Outcome}
  S9 -- questions / rejection --> S7
  S9 -- silence --> S8
  S9 -- approved --> S10[S10 Publish / list]
  S10 --> S11{S11 Customer admin gate?}
  S11 -- blocked --> S11a[Admin consent / allowlist request]
  S11a --> S12
  S11 -- clear --> S12[S12 End users connect at scale]
```

| State | What happens | Typical owner | Known friction (evidence) |
|---|---|---|---|
| S1 | Check the managed-auth directory | Agent | 548/687 have no managed app [S1] |
| S1b | Realise the managed app isn't enough | Developer | Missing scopes → 403/401 [S3]; shared quota [S2] |
| **S2** | Choose audience and scopes | Developer (agent can advise) | **Scope choice decides the path**: Gmail restricted scopes → verification + security assessment; `gmail.send`, `drive.file` stay outside it [S7, R2] |
| S3 | Portal + prerequisites | Developer | Microsoft publisher verification needs a Partner Program ID and a work account [S8]; Shopify partner registration fee for multi-merchant apps [S11] |
| S4 | Register app | Agent can prefill; human submits | Two Composio callback URIs [S4, S5]; Gmail "API not enabled" [S4] |
| S5 | Test | Developer | Google Testing: 100 test users, **tokens expire after 7 days** [S6]. Atlassian unreviewed-app warning [S12] |
| **S6** | Discover review requirement | — | Usually discovered **late**: Composio docs say only "complete any provider verification" [S5] [I] |
| S7 | Off-console assets | Founder / legal / security | Google: verified domain, homepage not only a login page, privacy policy on the same domain, demo video, scope justification [S6, S7]; security assessment cost reported at ≈ $540–1k+ [R1, ?] |
| **S8** | Submit, wait | Provider | Google sensitive/restricted: "several weeks" to "several months" [S6, S7]; no reviewer email after 3+ weeks [R3]. Salesforce AppExchange ~4–9 weeks [R4, ?]. HubSpot listing ~10 business days [R5, ?]. Notion listing 5–10 business days [S13] |
| S9 | Rejection / questions loop | Developer | Opaque channel, no "respond" button [R3] |
| **S11** | Customer admin gate | End user's admin | Microsoft admin consent, verified-publisher-only policies [S9]; GitHub org application policy [S14]; Slack admin approval [S10]; Google Workspace app controls [S6, partial] |
| S12 | Scale | — | Google unverified-app 100-user lifetime cap [S6]; GitHub expiring tokens for new apps from 5 Jan 2027 [S14]; Xero connection caps for uncertified apps [?] |

**Provider pattern taxonomy** (drives app selection in step 14 and is the classification the agent outputs for any app):

| Pattern | Definition | Providers (evidence) |
|---|---|---|
| **P1 Self-serve** | Any user can authorise immediately; review only for an optional marketplace listing. | GitHub [S14], Notion [S13], Slack unlisted [S10] |
| **P2 Self-serve with warning** | Shareable without review, but users see an "unreviewed" warning. | Atlassian 3LO [S12] |
| **P3 Scope-gated verification** | Works for test users; public use with sensitive/restricted scopes needs verification (+ security assessment). | Google [S6, S7] |
| **P4 Publisher + tenant-admin gated** | Technically usable, but consent is blocked by verification status and tenant policy. | Microsoft Entra [S8, S9] |
| **P5 Review/certification required for multi-tenant** | Public multi-customer use needs approval, certification or fees. | Shopify public [S11]; Salesforce AppExchange [R4, ?]; Xero [?]; HubSpot marketplace [R5, ?] |
| **P6 Per-instance** | The app or credentials vary per customer instance. | Shopify custom (per store) [S11]; Salesforce / Jira DC [?] |

> **Decision / output 4**
> - Creation (S3–S4) takes minutes. The **uncertainty concentrates at S2 (scope choice), S6 (late discovery), S8–S9 (opaque wait) and S11 (customer-admin gate)**. [I + evidence above]
> - Guides are organised along this state network, and each step names its **owner: agent / developer / provider / customer admin** (G3).
> - P1–P6 is the classification the agent must output for any app.

---

## 5. KPI tree

```
North star: developers reach an approvable OAuth app without surprises
├── A. Path known early (S1–S2, S6)
│   ├── A1 Correct "do I need my own app?" answer (managed vs. own)
│   ├── A2 Review requirement known before building (by audience × scope)
│   └── A3 Least-privilege scope chosen (avoids restricted tier where possible)
├── B. Effort and wait predictable (S3–S8)
│   ├── B1 Active effort estimate matches reality
│   ├── B2 Approval wait range matches reality (incl. "unknown" when unknown)
│   └── B3 Costs known upfront (assessment, partner fees)
├── C. No wasted cycles (S4–S9)
│   ├── C1 Registration errors avoided (callback URI, API enabled)
│   ├── C2 Assets ready before submission (domain, policy, video)
│   └── C3 First-submission approval
├── D. No downstream surprise (S11–S12)
│   ├── D1 Customer-admin gate anticipated, with admin instructions ready
│   └── D2 Caps / token expiry known (test users, 7-day tokens, connection caps)
└── Guardrail: guide accuracy (% claims verified / corrected / unverifiable; zero confident-wrong)
```

> **Decision / output 5:** each leaf maps to a guide field (step 14) and an evaluation check ([`eval.md`](README.md), planned). The guardrail is a hard gate: **an unverifiable claim is shown as unverified, never stated confidently.**

---

## 6. Prioritised outcome

Scored 1–3 on each axis. **Addressable** = how much a guide plus agent can change it.

| Drop-off / outcome | Frequency | Severity | Addressable | Evidence | Score |
|---|---|---|---|---|---|
| **A2 Late discovery of review requirement** | 3 | 3 (weeks–months) | 3 (knowable in advance) | S5, S6, S7, R2, R3 | **27** |
| **A3 Scope choice pushes into the restricted tier** | 2 | 3 (assessment, annual) | 3 | S7, R1, R2 | **18** |
| **D1 Customer-admin gate surprise** | 2 | 3 (blocks enterprise deals) | 2 | S8, S9, S14, S10 | **12** |
| C2 Missing assets at submission | 2 | 2 | 3 | S6, S7 | 12 |
| B2 Unpredictable approval wait | 3 | 3 | 1 (ranges only) | S6, R3, R4 | 9 |
| C1 Registration errors | 2 | 1 | 3 | S4, S5 | 6 |
| S3 Account-prerequisite dead end | 1 | 3 | 2 | S8, S11 | 6 |

**First-hand developer evidence.** Thirteen first-hand items (DR1–DR13) from Hacker News, GitHub issues, Stack Overflow and Google's developer forum (R3). Reddit could not be read (known gap).

| # | Who / where, date | What they hit | State | Hypothesis |
|---|---|---|---|---|
| DR1 | Agent builder, HN, 2026-11-26 | Gmail agent that only drafts emails: passed verification, then asked for a paid security assessment. "First for my self then I made it for other people, hence the additional verification." | S2, S6, S7 | H1, H2, audience trigger |
| DR2 | Startup, HN, 2025-11-27 | Launching publicly while still in security review | S7–S8 | H3 |
| DR3 | Ask HN thread, 2019 | Security-review cost ($15k–75k, pre-CASA); a bootstrapped startup called it "a huge surprise" and removed its Gmail integration | S6, S7 | H1, H3 |
| DR4 | Developer, HN, 2019 | Approved and published, yet users still see "not verified" | S9–S10 | H4 |
| DR5 | Open-source app, GitHub, 2026-11-30 | "we need to know the options and cost before shipping" (restricted `gmail.modify`) | S2, S6 | A2/A3 |
| DR6 | Startup, GitHub, 2026-10-13 | Scope audit + security-assessment plan before release | S2, S7 | H2, H3 |
| DR7 | Indie app, GitHub, 2026-09-24 | Verification is the release blocker "beyond test users"; 7-day tokens, 100 users; data on-device may avoid the assessment | S5→S6 | H1 |
| DR8 | Indie app, GitHub, 2026-11 | Runs on `*.workers.dev`; needs a custom domain before brand verification | S7 | H3 |
| DR9 | Three projects, GitHub, 2026 | Microsoft "Need admin approval" blocks users in large organisations | S11 | H5 |
| DR10 | Connector project, GitHub, 2026-09-09 | Publisher verification needs a legal entity; "Blocked on registering a legal entity." | S3, S11 | H3, H5 |
| DR11 | Stack Overflow, 2018–2022 | No response after submission; "stuck … almost a year"; "How long will it take?" | S8–S9 | H4 |
| DR12 | Stack Overflow, 2021–2022 | Refresh tokens expiring every 7 days in testing | S5 | KPI D2 |
| DR13 | Open-source app, GitHub, 2026-12-05 | Restricted Gmail scopes: the assessment applies only if restricted data is stored or transmitted on servers | S2, S7 | H2 |

**What the evidence says:**
1. **The trigger is the audience change** (self → others), not app creation (DR1, DR7).
2. **Developers want scope consequences and cost before shipping** (DR5, DR6).
3. **Waits are opaque and sometimes indefinite** (DR4, DR11, R3). Guides can give ranges plus recovery moves, not promises.
4. **Customer-admin consent is a recurring blocker for Microsoft** (DR9, DR10), and it hits the *end user*, not the developer.
5. **Test-mode limits surprise people** (DR12).
6. Gap: little first-hand evidence for Slack, HubSpot, Shopify, Salesforce or Xero. Those guides rely on documentation and say so.

> **Decision / output 6:** the primary outcome is **know the path before you build: does my audience × scope trigger review, what it requires, what it costs and how long it takes** (A2 + A3). Secondary: **anticipate blockers and have the recovery ready** (KPI D1 and C2; state S9). Waits (B2) are shown as **sourced ranges with confidence**, not promises.

---

## 7. Segments

**BYO status decides *when* you need your own app; audience × scope decides *how hard* it is.** A BYO app used only by your own team can be painless; a managed-app user going public with Gmail scopes hits the hardest path. BYO vs. managed is therefore not the main segmenting variable.

| Dimension | Values |
|---|---|
| Stage | Prototype (own account) · Private (own org) · **Public (any customer)** |
| App status on Composio | Managed · BYO |
| Scope tier | Basic · Sensitive · Restricted / admin-only |
| Org type | Indie · Startup · Enterprise platform |
| Reader | Human developer · **Coding agent** |

| Segment | Pain intensity | Value | Pick |
|---|---|---|---|
| Prototype, any app | Low (test mode works) | Low | — |
| Private / internal tool | Low–medium | Medium | — |
| **Startup/indie going public, sensitive/restricted scopes or review-gated provider** | **High** | **High**: converts to production usage | **Primary** |
| Enterprise platform | High, but has staff and partner relationships | High | Later |
| Coding agent acting for the developer | Same as its human | High (LLM-first developer tooling) | **Secondary persona** |

> **Decision / output 7:** primary = **an agent builder (indie/startup) taking an agent from prototype to public production, who needs their own OAuth app** (BYO, or managed but outgrowing it). Secondary persona = **their coding agent**. Guides branch by audience (testing / private / public), so prototype users are still served cheaply.

---

## 8. Ideal behaviour

1. **Before writing integration code**, look up App X and learn: do I need my own app now or later? Which path pattern (P1–P6)? Which scopes push me into review?
2. **Pick least-privilege scopes** that avoid the restricted tier where the product allows it.
3. **Start long-lead items on day 1, in parallel**: domain verification, homepage and privacy policy, demo video, partner-programme or publisher verification, security-assessment vendor.
4. Register the app correctly the first time (right callback URI, API enabled), letting an agent do everything except the human-only steps.
5. Ship to test users while review runs, **aware of test-mode limits** (e.g. 7-day tokens, 100 users).
6. Submit once with a complete package, and know how to respond if questioned.
7. **Hand enterprise customers' admins a ready consent / allowlist instruction.**
8. Share the guide with teammates and paste it into their coding agent.

> **Decision / output 8:** the guide's section order follows this sequence: *verdict → path by audience → start-now long-lead items → step list with owners → submission package → blockers & recovery → customer-admin kit → Composio wiring → evidence.*

---

## 9. Hypotheses

| # | Hypothesis | Falsified if | Test |
|---|---|---|---|
| H1 | Review requirements are **invisible at creation time**. | Console states the requirement upfront. | Google, Microsoft attempts |
| H2 | **Scope choice silently decides the path**. | Same requirements regardless of scope. | Google (basic vs. sensitive vs. restricted) |
| H3 | **Off-console prerequisites** are the long pole, not the console. | Everything completes inside the console in < 1 h. | Google, Microsoft |
| H4 | Providers **don't publish reliable timelines**. | Docs give firm SLAs. | Docs |
| H5 | The **customer-admin gate** is invisible from the developer's side until a customer is blocked. | Console clearly warns. | Microsoft, GitHub org policy |
| H6 | **Self-serve providers really take minutes** (P1). | Hidden gates appear. | GitHub, Notion |
| H7 | **Composio wiring errors** (callback URI, API not enabled) cost a cycle. | Docs consistent and both paths work. | Docs + connect test |
| H8 | **An agent can do most console data entry**; humans are needed for login, MFA/CAPTCHA, legal acceptance, domain verification and submission. | Agent blocked much earlier, or can do everything. | All attempts |
| H9 | **Public docs contradict each other** (caps, fees, timelines). | Sources agree. | Docs |

**Attempt protocol:** per provider, log time per state, every field demanded, where review or warnings appear, what works in test mode, agent-doable vs. human-only steps, and screenshots without account details. **Never** submit for review, accept paid plans, click Allow on consent screens, or record client secrets.

> **Decision / output 9:** H1, H2, H5 and H8 are the most decision-relevant. If true, they justify (a) the verdict-first guide, (b) a scope-aware path, (c) the customer-admin kit and (d) the explicit agent/human split.

---

## 10. Hands-on tests

**Method:** hands-on attempts on 2026-12-05. An agent (Claude in Chrome) drove the consoles; a human handled sign-ins, terms and account choice. Every attempt stopped before any grant, submission or payment, and all test apps were deleted afterwards.

| Provider | What was done | Active time | Human-only steps | Pattern |
|---|---|---|---|---|
| Google | Project → branding → client (Composio callback) → basic/sensitive/restricted scopes → audience → consent screen as non-test and test user | ~15 min | Cloud ToS, User Data Policy, account choice | P3 |
| GitHub | OAuth app → authorise screen (cancelled) | ~2 min | None | P1 |
| Notion | OAuth connection → consent + page picker (cancelled) | ~3 min | Developer Terms | P1 (+ page-picker caveat) |
| Microsoft | Entra → App registrations with a personal account | — | Sign-in | **Blocked before P4: no tenant** |
| Atlassian | Not attempted; docs only | — | — | P2 [S] only |

**Results by hypothesis:**

| # | Result | Evidence |
|---|---|---|
| H1 | **Confirmed [T].** Google says only "you *may* need to verify" when choosing the audience; Verification Center says "not required" in Testing **even with a restricted scope configured**. The wall appears only when someone outside the test list connects. | GC1, GC5, GC9 |
| H2 | **Confirmed [T].** One app, one screen: `drive.file`/email = non-sensitive, `gmail.send` = sensitive, `gmail.readonly` = restricted. | GC4 |
| H3 | **Confirmed [T].** Google: Publish disabled until branding (homepage, privacy policy, authorized domain) is complete. Microsoft: a personal account **cannot register an app at all** ("creating applications outside of a directory has been deprecated"). | GC6, M1 |
| H4 | **Confirmed [S/D].** Docs say "several weeks"; reports describe silence for weeks to months. | S6, S7, DR11, R3 |
| H5 | **Supported [S/D], not tested.** No tenant or org available. A related wall was tested: Google's test-user list blocks everyone else with a 403. | DR9, DR10, S9, S14, GC9 |
| H6 | **Confirmed [T].** GitHub 2 min, Notion 3 min, no review. | GH1–GH4, N1–N3 |
| H7 | **Partly confirmed.** v1/v3 inconsistency is real [S]; the v3 callback is live (it answered the cancelled flows with "Invalid state") [T]; v1 untested. **New [T]:** registering the Composio callback in Google auto-adds `composio.dev` as an authorized domain, which the developer cannot verify. | GC3, GH5, N4 |
| H8 | **Confirmed [T].** The agent filled every form; humans were needed for sign-in, terms/policy acceptance, account choice and tenant creation. | all attempts |
| H9 | **Confirmed [S/?].** Xero caps (5 vs. 25), Salesforce fee, Composio callback (v1 vs. v3). | step 6 sources |

**Discovered findings F1–F6 (not hypothesised):**
- **F1 What the end user sees is the real test of "approved enough".** Google shows the **redirect URI's domain** (here `composio.dev`), not the app name, until brand verification; it blocks non-test users and warns test users ("Google hasn't verified this app", default button "Back to safety"). GitHub and Notion show the developer's app name immediately. [T]
- **F2 Quiet failure after a "successful" connection.** Notion's primary button is "Select pages": if users don't share pages, the connection works and the agent finds nothing. [T]
- **F3 Trust signals for new apps.** GitHub shows "Created less than a day ago", "Fewer than 10 GitHub users", "Not owned or operated by GitHub". [T]
- **F4 Error messages don't explain the gate.** Microsoft: AADSTS16000 about a "Microsoft Services" tenant; Google: a misleading "Ineligible accounts not added" while the account was added. [T]
- **F5 Account type changes the path.** Personal Google accounts have no Internal option; personal Microsoft accounts have no app registration. [T]
- **F6 Google now offers "Use this client for an AI-powered agent"** on client creation. Relevance to Composio users unknown. [T, ?]

**Corrections to earlier beliefs:**

| Earlier belief | Correction |
|---|---|
| Microsoft's path starts at publisher verification (P4) | It starts **one step earlier**: you need a tenant. |
| The `composio.dev` domain issue is the headline finding | It is the headline **Composio-specific** finding; the generic lesson is F1. It lives in each guide's Composio section. |
| GitHub org policy would be tested | Not tested (no org); stays [S]. |

> **Decision / output 10:** H1, H2, H3, H6 and H8 are confirmed first-hand; H5 rests on sources and developer reports and is labelled so. The guide adds **"What your users will see"** (F1–F3) and **"Errors and what they mean"** (F4), and asks for **account type** up front (F5).

---

## 11. Insights, personas, jobs to be done

| # | Insight | Product consequence |
|---|---|---|
| I1 | Creating an OAuth app takes minutes; **knowing the path is the product**. | Verdict first; click-paths short and secondary. |
| I2 | The path is decided by **audience × scope × account type**, not by the provider alone. | Guides branch by audience; the agent states which inputs it assumed. |
| I3 | Gates are **invisible until someone else tries to connect**. | Each guide states the trigger ("the moment a non-test user connects…"). |
| I4 | The long poles are **off-console**: domain, policy pages, legal entity, tenant, security assessment. | "Start now" list at the top of every guide. |
| I5 | The end-user screen is where problems show. | "What your users will see", per stage. |
| I6 | Evidence is uneven: tested for some claims, docs for others, anecdote for waits. | Every claim carries a tag; waits are ranges with a basis; "unknown" is allowed. |
| I7 | Agents can do the data entry; humans own identity, legal and submission. | Every step has an owner; a paste-ready block for the coding agent. |

| | A. Indie / startup agent builder going public (**primary**) | B. Their coding agent (**secondary reader**) | C. Customer admin (**recipient**) |
|---|---|---|---|
| Situation | Prototype works on own account; first real users next week | Asked "set up Gmail OAuth for this app" | An employee clicked "connect" and hit "Need admin approval" |
| Wants | Will this take an hour or a month? What do I start today? What will cost money? | Exact fields, URIs, scopes; where to stop and hand back | What is this app, what does it access, how do I approve it? |
| Fails when | Discovers review at launch (DR1, DR3, DR7) | Invents steps or claims it can submit | Gets an unverified-publisher prompt with no explanation (DR9) |

**Jobs to be done:**
- A: *When my agent works for me and I'm about to let others use it, I want to know the path, effort, cost and blockers for each app, so that I can plan the launch and not be surprised.*
- B: *When I'm asked to set up a provider OAuth app, I want unambiguous steps marked agent vs. human, so that I do my part and hand back the rest.*
- C: *When a user asks to connect an unfamiliar app, I want a clear description and approval steps, so that I can decide quickly.*

> **Decision / output 11:** A shapes the guide's order; B shapes the Markdown export and owner labels; C gets a **forwardable admin note** inside the guide.

---

## 12. Problem statement

> **Developers building AI agents** who are moving from a prototype to real users **can't predict the path to a provider OAuth app their users can actually connect to**: whether review applies, how long it takes, what it costs, and what will block it. **Evidence:** providers let you create and test with no warning that review will apply (GC1, GC5); the trigger is the audience change (DR1, DR7); scope choice silently selects the restricted tier (GC4, DR5); prerequisites live outside the console (GC6, M1, DR8, DR10); waits are opaque (DR11, R3). **Why now:** agents need many write-capable, sensitive scopes, and builders ship in days. **So what:** for the developer, a launch slips by weeks or an integration is dropped (DR3); for the platform, 548 of 687 OAuth toolkits depend on the developer getting this right, so unpredictability caps production usage.

> **Decision / output 12:** the problem is **predictability**, not setup mechanics. Success = the developer's real path matches the guide.

---

## 13. Solution options and choice

Scored 0–2 against the success criteria in [§0](#0-method) (A problem understanding · B decisions & scope · C useful guidance · D live generation · E evidence judgment · F use of agents · G delivery) and effort within the budget.

| Option | A | B | C | D | E | F | G | Effort | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| O1 Static Markdown guides only | 1 | 1 | 2 | 0 | 1 | 0 | 2 | Low | Fails D |
| O2 Checklist / quiz → path recommendation | 2 | 2 | 1 | 0 | 0 | 0 | 2 | Low | Fails D, E |
| **O3 Library + live agent generating evidence-tagged guides (same pipeline)** | 2 | 2 | 2 | 2 | 2 | 1 | 2 | Medium | **Core** |
| **O4 O3 + hands-on attempt logs baked into library guides** | 2 | 2 | 2 | 2 | 2 | 2 | 2 | Done | **Core** |
| O5 Live agent that drives the provider console | 1 | 1 | 1 | 2 | 1 | 2 | 0 | High | Cut: needs the user's logins; fragile; credential risk |
| O6 MCP server / API for coding agents | 1 | 1 | 1 | 1 | 0 | 2 | 1 | Medium | Initially cut to a Markdown endpoint; **reinstated, see step 14 decision update** |
| O7 Feed into managed-app onboarding | 1 | 1 | 0 | 0 | 0 | 0 | 0 | — | Go-to-market only |

> **Decision / output 13:** build **O3 + O4**: one agent pipeline produces both the library (then human-checked against the hands-on attempts) and live guides. Add a Markdown view per guide (persona B). **Cut:** live console driving, user accounts, persistence beyond a store for generated guides, admin features. (MCP: see the step 14 decision update.)

---

## 14. Solution specification

The architecture is in [`architecture.md`](architecture.md).

**Inputs:** app name or URL (+ optional: audience stage, use case, account type, whether restricted data touches your servers). Missing inputs → the agent states its assumption and shows the other branches.

**Guide anatomy** (order from step 8; each section maps to a KPI leaf):

| # | Section | Contents | KPI |
|---|---|---|---|
| 1 | **Verdict** | Pattern P1–P6; per audience stage: difficulty, trigger, effort, wait range (with basis), cost, review yes/no; one **Do this next** line | A1, A2, B1–B3 |
| 2 | **Do you need your own app?** | Composio-managed available? When you'll outgrow it | A1 |
| 3 | **Scope decides the path** | Scope tiers for typical agent use; least-privilege alternatives; **Your options** block | A3 |
| 4 | **Start now** | Off-console long-lead items with owner | C2 |
| 5 | **Steps by stage** | Testing → private → public → after approval; each step: owner, est. time, evidence tag, official link; **submission checklist**; dev/staging/prod apps | G3, C1, C3 |
| 6 | **What your users will see** | Per stage: consent-screen name, warnings, caps, token expiry, pickers; **end-user briefing note** | D2 |
| 7 | **Blockers and recovery** | Known rejections, silent waits, errors translated into causes and next moves | C3 |
| 8 | **Customer-admin kit** | When a customer's admin can block you + a forwardable admin note | D1 |
| 9 | **Composio section** | Managed vs. own, auth config, callback URI (v1/v3 flag), provider-specific gotchas | C1 |
| 10 | **Evidence** | Every claim tagged with link; "last checked" date; conflicts shown, not silently resolved | Guardrail |
| — | **Share** | Stable URL, copy as Markdown, paste-into-your-coding-agent block | G1 |

**The agent's job (live and library):** resolve the app → check the managed-auth directory → read official provider docs first, then reported sources → classify by audience × scope × account type into P1–P6 → draft the guide → **self-check** (every claim has a source or is marked unverified; numbers carry a basis; conflicts surfaced; no "you're done" without the audience gate) → render. Target: first content in seconds, full guide in about 2 minutes (G4). When sources are thin, say "unknown" and how to find out.

**Library (5 apps, one per distinct challenge):**

| App | Pattern | Why it's in | Evidence level |
|---|---|---|---|
| Gmail (Google) | P3 | Hardest common path: scope tiers, verification, security assessment, test caps, `composio.dev` branding issue | **[T]** + S + D |
| GitHub | P1 (+ org policy gate) | The "it really is minutes" baseline; token-expiry change | **[T]** + S |
| Notion | P1 + page-picker caveat | Easy approval, quiet failure for agents | **[T]** + S |
| Microsoft Outlook / Teams | P4 (+ tenant prerequisite) | Enterprise-admin gate and publisher verification; most-reported pain | **[T] tenant prerequisite only** (M1); P4 gates S + D, untested |
| Shopify | P5 / P6 | Per-store custom vs. public review + fee: a different shape of gate | S only; no first-hand pain evidence (stated in the guide) |

Atlassian (P2), Slack, HubSpot, Salesforce and Xero are left for **live generation**.

> **Decision / output 14:** the specification above is the contract for [`architecture.md`](architecture.md) (pipeline, schema), the implementation plan (library apps), the edge-case catalogue (missing inputs, thin sources, conflicts, non-OAuth apps) and the evaluation plan.

> **Decision update (2026-12-05), from architecture review.** A full pass against the problem statement, the journey (§4) and the developer evidence (§6) added the following; the details are in [`architecture.md` §1](architecture.md#1-decisions).
> - **Verdict:** a deterministic **difficulty** rating per stage (Easy / Moderate / Hard / Very hard / **Blocked for your account type**), an explicit **trigger** per stage (I3) and one **Do this next** line.
> - **Scopes:** a **Your options** block (narrow scopes, managed app, users bring their own client, keep restricted data off servers) and an input for "does restricted data touch your servers?" (DR7, DR13).
> - **Steps:** a **submission checklist** (restores step 8's "submission package"; KPI C3), **dev / staging / prod** apps, and an **After approval** block (recurring obligations and re-review triggers).
> - **What your users will see:** a forwardable **end-user briefing note** (F1, F2).
> - **Live attempts:** credential-free **probes** of each provider's public OAuth endpoints, tagged [T-probe] (G7 for unfamiliar apps).
> - **Journey navigator:** a copilot panel that knows where the developer is (S0–S12), re-points "Do this next" accordingly, answers only from the guide, and helps at S8 (waiting) and S9 (reviewer questions). The guide stays the single source of truth.
> - **Sharing:** public permalinks with link previews, Markdown and `llms.txt`, open-in-assistant links, and an **MCP server**. This **reverses the O6 cut**: coding agents are a named reader (persona B) and MCP is the native channel for them.
> - **Measurement hooks:** a per-stage **"Did this match your experience?"** signal (makes the north star measurable) and **slugs aligned to Composio toolkit slugs** (enables the supply-health metric and embedding on toolkit pages).

---

## 15. Measurement

**Measured now:**

| What | How | Pass |
|---|---|---|
| **Verification sample** (G6) | ~10 claims per library guide (~50), stratified: path/verdict, time, cost, steps, end-user screen, Composio wiring. Each checked by hands-on [T] or re-reading the primary source [S]. | Table claim → method → **verified / corrected / unverifiable**; every correction listed |
| Accuracy guardrail | Count of confidently stated claims later found wrong | **0** in the sample; unverifiables shown as such |
| Live-agent evaluation (G4) | 8 unseen apps (e.g. Atlassian, Slack, HubSpot, Salesforce, Xero, Zoom, Dropbox, Linear): correct pattern? official source cited? audience branches present? invented numbers? time to full guide | ≥ 7/8 correct pattern; 0 invented numbers; ≤ ~2 min |
| Usefulness (cold read) | One person not involved reads one guide | Can say what to do first, how long, what blocks |

**If shipped inside Composio (stated, not measured):**
- North star: **path accuracy**, the share of developers whose real path (review yes/no, wait range, blockers) matched the guide (in-guide "did this match?" + toolkit telemetry).
- Product: guide → auth config created → first non-developer connected account, per toolkit; first-submission approval rate.
- Health: % of BYO OAuth toolkits with a guide checked in the last 90 days; correction rate.
- Guardrails: confident-wrong reports; stale guides past their check date.

> **Decision / output 15:** accuracy is the gate, coverage second. The evaluation plan implements the sample and the 8-app live set.

---

## 16. Risks, trade-offs, go-to-market, next steps

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Agent invents requirements, waits or fees | High / high | Official-source-first; every claim tagged; numbers need a basis; self-check; "unknown" allowed |
| Provider policy drift (e.g. GitHub token change, 5 Jan 2027) | Medium / medium | "Last checked" per claim; scheduled re-check of the library |
| Live latency or search failure | Medium / high | Stream sections; cache; graceful partial guide with gaps marked |
| A non-OAuth-2.0 app is requested | Medium / low | Detect and say so; give the auth type and a short note |
| Over-indexing on Composio internals vs. a generic developer | Medium / medium | Generic guide; Composio specifics confined to the Composio section |
| Credentials leak into the repository | Low / high | No secrets captured in testing; secret scanning in CI |

**Trade-offs made:**
- **Research-and-probe live agent** over console driving: reliable, no credentials; full attempts stay in the library's evidence.
- **5 deep guides** over many shallow ones: accuracy over coverage.
- **Ranges with basis** over single numbers: honest, but less satisfying.
- **Testing on personal accounts:** cheap and safe, but enterprise gates (H5) stay untested.

**Go-to-market inside Composio:**
1. Embed the verdict + "start now" on each BYO toolkit page next to the existing click-paths.
2. Serve guides as Markdown and over MCP so coding agents read them.
3. Trigger the guide when a developer creates a custom auth config.
4. Internal use: the same pipeline maps which toolkits could be converted to managed apps.

> **Decision / output 16:** proceed to the engineering documents: [`architecture.md`](architecture.md), then the implementation plan, edge cases and evaluation plan.

---

## Decision log

| Step | Decision |
|---|---|
| 1 | Value = predictability + evidence + agent/human split; Composio section in every guide |
| 2 | OAuth 2.0 only; paths by audience; customer-admin gates in scope |
| 3 | North star = no surprises; proxy = guide accuracy |
| 6 | Primary outcome = know the path before you build (A2 + A3) |
| 7 | Primary = indie/startup builder going public; secondary = coding agent |
| 10 | Add "What your users will see", error translation, account-type question; Microsoft tenant prerequisite |
| 13 | Build library + live agent from one pipeline; cut console driving |
| 14 | Library = Gmail, GitHub, Notion, Microsoft, Shopify |
| 14 (update) | Difficulty, trigger, Do this next, options, submission checklist, after approval, briefing note, probes, journey navigator, MCP (reverses O6 cut), feedback signal, Composio-aligned slugs |
| 15 | Accuracy is the gate; ~50-claim verification sample; 8-app live evaluation |

---

## Appendix: sources

All accessed 2026-12-05. Curated excerpts and screenshots will move to `docs/evidence/` (planned).

**Official [S]**
- S1 Composio managed-auth directory: https://docs.composio.dev/toolkits/managed-auth
- S2 Composio managed vs. custom auth: https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app
- S3 Composio GitHub issues #5616, #5033: https://github.com/ComposioHQ/composio/issues
- S4 Composio toolkit pages: https://docs.composio.dev/toolkits/gmail , /pipedrive , /xero , /shopify
- S5 Composio white-labelling: https://docs.composio.dev/docs/authentication/white-labeling-authentication
- S6 Google testing/production, user caps, unverified screen: https://support.google.com/cloud/answer/15549945 , https://support.google.com/cloud/answer/7454865 , https://support.google.com/cloud/answer/13463073 , https://support.google.com/cloud/answer/13464321
- S7 Google restricted-scope verification + security assessment: https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification , https://support.google.com/cloud/answer/13465431
- S8 Microsoft publisher verification: https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview
- S9 Microsoft user/admin consent: https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/configure-user-consent , https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/configure-admin-consent-workflow
- S10 Slack distribution + Marketplace: https://docs.slack.dev/app-management/distribution , https://docs.slack.dev/slack-marketplace/slack-marketplace-app-guidelines-and-requirements
- S11 Shopify distribution, review, fees: https://shopify.dev/docs/apps/launch/distribution , https://shopify.dev/docs/apps/launch/app-store-review , https://shopify.dev/docs/apps/launch/distribution/revenue-share
- S12 Atlassian OAuth 2.0 (3LO): https://developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/
- S13 Notion authorization + Marketplace: https://developers.notion.com/guides/get-started/authorization , https://developers.notion.com/guides/connections-and-tokens/public-integrations/marketplace-listing
- S14 GitHub OAuth apps vs. GitHub Apps: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app , https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps

**Reported [R] / conflicting [?]**
- R1 Security-assessment cost/time (vendor): https://www.agenticfabriq.com/blog/google-oauth-verification-casa , https://developer.nylas.com/docs/provider-guides/google/google-verification-security-assessment-guide/
- R2 Scope choice decides the path: https://nhimg.org/articles/google-oauth-scope-choices-determine-review-casa-and-launch-timing/
- R3 Google forum, stalled verification: https://discuss.google.dev/t/restricted-scope-oauth-verification-no-first-email-3-weeks-after-submission-casa-assessor-blocked/378566 , https://discuss.google.dev/t/oauth-verification-blocked-no-reviewer-email-or-response-button/406812
- R4 Salesforce AppExchange review fee/timeline (conflicting figures): https://appnigma.ai/blogs/salesforce-appexchange-security-review-fee-2026/ , https://www.cloudspress.com/appexchange-security-review-cost-fees-timing-and-what-to-budget/
- R5 HubSpot listing requirements (official, partially read; third-party timing unverified): https://developers.hubspot.com/docs/apps/developer-platform/list-apps/listing-your-app/app-marketplace-listing-requirements
- [?] Xero uncertified-app limits (5 vs. 25): https://developer.xero.com/documentation/best-practices/managing-connections/connections/ , https://community.xero.com/developer/discussion/119013170

**First-hand developer reports [D]**
- DR1 https://news.ycombinator.com/item?id=50660286
- DR2 https://news.ycombinator.com/item?id=46068795
- DR3 https://news.ycombinator.com/item?id=19873251 · DR4 https://news.ycombinator.com/item?id=19875896
- DR5 https://github.com/Colinbits-Labs/KStream/issues/38
- DR6 https://github.com/hushh-labs/hushh-research/issues/7900
- DR7 https://github.com/AlexToebes/clearbox/issues/10
- DR8 https://github.com/EvilTwinHL/mnemos-note/issues/13
- DR9 https://github.com/mayurrawte/teamsly/issues/225 , https://github.com/paulmupeters/spxlsx/issues/5 , https://github.com/parula-app/parula/issues/1063
- DR10 https://github.com/eichler-ai/connectors/issues/247
- DR11 https://stackoverflow.com/questions/52561945 , https://stackoverflow.com/questions/59248311 , https://stackoverflow.com/questions/73272263
- DR12 https://stackoverflow.com/questions/66307450 , https://stackoverflow.com/questions/73845607
- DR13 https://github.com/willoucom/notch/issues/26

**Hands-on [T]** (2026-12-05; logs and cropped screenshots to be published under `docs/evidence/hands-on/`)
- GC1–GC11 Google Cloud console · GH1–GH5 GitHub · N1–N4 Notion · M1 Microsoft
