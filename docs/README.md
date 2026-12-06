# Documentation

> **Status:** Living index · **Last updated:** 2026-12-06 · **Owner:** project maintainer

Read in this order. Each document opens with a one-paragraph summary and a status line.

| # | Document | What it answers | Status |
|---|---|---|---|
| 1 | [product.md](product.md) | What problem, for whom, why this solution: the 16-step product reasoning, hands-on findings and decisions | Accepted |
| 2 | [architecture.md](architecture.md) | How the system works: decisions A1–A35, data model, pipeline, copilot, API, storage, security, CI/CD | Accepted |
| 3 | [implementation-plan.md](implementation-plan.md) | Build order: milestones M0–M9, acceptance criteria, budget, roles, risks | Accepted |
| 4 | [edge-cases.md](edge-cases.md) | Every failure, unusual input and provider situation, with expected behaviour, copy and test ID | Accepted |
| 5 | [eval.md](eval.md) | How we show it works: verification sample, held-out live evaluation, copilot check, cold read | Accepted |
| 6 | [verification.md](verification.md) | Results: 50 sampled claims verified, corrected or unverifiable, with sibling checks | Complete |
| 7 | [demo.md](demo.md) | Demo runbook: rehearsal, pre-flight, graceful failure | Ready |
| — | [eval-results/](eval-results/) | Answer key, development and held-out evaluation reports, copilot check | Complete |
| — | [evidence/](evidence/README.md) | Curated sources, developer reports, hands-on logs, cropped screenshots, library corrections | Complete |

**Identifiers used across documents:** goals G1–G9 and journey states S0–S12 ([product.md](product.md)); architecture decisions A1–A35 ([architecture.md](architecture.md#1-decisions)). Source IDs (S, R, DR, GC, GH, N, M) resolve in the [product.md sources appendix](product.md#appendix-sources).
