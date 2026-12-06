# Demo runbook

> **Status:** Ready · **Last updated:** 2026-12-06 · **Owner:** project maintainer
>
> **Summary.** How to show oauth-path live: what was rehearsed (and what never is), a pre-flight checklist, the demo path, and what to do when a live run fails. Decision A35 in [architecture.md](architecture.md#1-decisions); the run modes are in [architecture §15](architecture.md#15-demo-and-reviewer-setup).

## 1. Rehearsal

| Rule | How it was met |
|---|---|
| Rehearse on the development set only, never the held-out evaluation apps ([eval.md E1](eval.md)) | The 8 development apps (Asana, Calendly, Spotify, Discord, Box, Pipedrive, Figma, Intercom) were run end to end on 2026-12-06 ([report](eval-results/2026-12-06-dev.md)). The held-out apps were run once, for the evaluation only. |
| Rehearsal output is for tuning only; nothing is pre-cached | Rehearsal and evaluation runs use an in-memory store (`pnpm eval`), so production storage holds no rehearsal guides: any app outside the library is generated live on request. The recorded guides under `docs/eval-results/guides/` are evaluation records, not served by the site. |
| Likely requests work | The development set covers the patterns most requests fall into: self-serve (Calendly, Box), review for public launch (Asana, Spotify, Discord, Pipedrive, Figma, Intercom) and a non-OAuth request (resolve stops early, $0.04). |

## 2. Pre-flight (15 minutes before)

| Check | How | Expected |
|---|---|---|
| Health | `curl https://oauth-path-guides.vercel.app/api/health` | `"status":"ok"`, `"mode":"full"`, `anthropic`, `redis` and `ipHashSalt` all `true` |
| Model credit | Anthropic Console → Usage | Headroom for at least three runs (~$0.80 each) |
| Daily cap | `GEN_PER_DAY` in Vercel (production: 5) | Today's count well under the cap; if several people will generate, raise it and redeploy now (env changes apply on the next deployment) |
| Library | Open `/guides/gmail` and `/how-it-was-built` | Both render; the copilot panel opens |
| A fresh app | Pick an app not in the library and not generated before on production | Not in the home page's guide list |

## 3. Demo path (about 5 minutes)

1. **Home → Gmail guide.** Read the verdict row by row: testing needs no review, the internal path needs a Workspace, public launch needs verification and a security assessment for restricted scopes. Open one claim to show its tag, quote and source.
2. **What your users will see** (Gmail): the `composio.dev` account chooser and the 403 for non-testers, with the hands-on screenshot on [/how-it-was-built](https://oauth-path-guides.vercel.app/how-it-was-built#hands-on).
3. **Copilot:** "We submitted three weeks ago and haven't heard back." It moves the journey to *Waiting for review* and answers with cited claims. Then an uncovered question ("How do Gmail push notifications work?") to show "not covered".
4. **Live guide:** generate the fresh app from pre-flight. Sections stream in from about 70 s; the full guide with self-check takes about two minutes. While it runs, show the evidence tags arriving and the run's activity log.
5. **Close on [/how-it-was-built](https://oauth-path-guides.vercel.app/how-it-was-built):** the verification totals and the held-out evaluation, including the missed gate.

## 4. If something fails

| Failure | What the audience sees | What to do |
|---|---|---|
| A live run stops part-way (refusal, token limit, a stage error) | The guide is kept with a banner naming the missing sections ([EC-D01](edge-cases.md)) | Show what arrived and its evidence; open the library guide with the same pattern (e.g. GitHub for self-serve, Gmail for review) |
| Search or fetch is unavailable | "Couldn't reach search right now. Try again in a minute." ([EC-C12](edge-cases.md)) | Retry once; otherwise continue with the library |
| Daily cap reached | "Today's limit for new guides has been reached…" ([EC-I02](edge-cases.md)) | Continue with the library; raising `GEN_PER_DAY` in Vercel needs a redeploy, so do it in pre-flight, not mid-demo |
| The run is slow | Sections already streamed stay readable | Narrate the streamed sections; the run continues in the background and its permalink works afterwards |
| Production is down | — | Run locally in read-only mode (`pnpm install && pnpm dev`): every library guide and this page work with no secrets |
