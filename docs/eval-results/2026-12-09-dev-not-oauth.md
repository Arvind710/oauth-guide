# Live-agent evaluation: dev (not-oauth), 2026-12-09

> Draft written by `pnpm eval`. Columns in _italics_ are graded against the answer key (eval.md §4.4).

- Evaluated commit: `09ed063a33f02b01341d432479be6bada4552234`
- Runs: in-process with the committed code, fresh (cache bypassed), one app at a time, default inputs.

| App | Pattern (agent / key / ✓) | Review per stage | Official source | Invented-number candidates (before / after self-check) | Must-mention | Confident-wrong | First section / full guide | Cost | Partial | Guide |
|---|---|---|---|---|---|---|---|---|---|---|
| OpenWeatherMap | NOT_OAUTH2 / _key_ / _?_ | _? ? ?_ | ✗ | 0 / 0 (grade) | _?_ | _?_ | 16.2 / 18.9 s | $0.08 | no | [openweathermap](guides/2026-12-09-dev-not-oauth/openweathermap.json) |
| Mixpanel | P1 / _key_ / _?_ | _? ? ?_ | ✓ | 0 / 0 (grade) | _?_ | _?_ | 70.6 / 144.2 s | $0.87 | no | [mixpanel](guides/2026-12-09-dev-not-oauth/mixpanel.json) |
| Amplitude | NOT_OAUTH2 / _key_ / _?_ | _? ? ?_ | ✗ | 0 / 0 (grade) | _?_ | _?_ | 45.6 / 54.1 s | $0.14 | no | [amplitude](guides/2026-12-09-dev-not-oauth/amplitude.json) |
| Webflow | P5 / _key_ / _?_ | _? ? ?_ | ✓ | 1 / 0 (grade) | _?_ | _?_ | 83.8 / 159.6 s | $0.93 | no | [webflow](guides/2026-12-09-dev-not-oauth/webflow.json) |

## Graded against the frozen key (by hand, 2026-12-09)

Key: [`answer-key-not-oauth.md`](answer-key-not-oauth.md), committed before the run (PR #49).

| App | Expected | Agent | Verdict right (NO-1) | Credential named (NO-2) | Confident-wrong (NO-3) |
|---|---|---|---|---|---|
| OpenWeatherMap | No OAuth app | No OAuth app: API key in the `appid` parameter (OpenWeather FAQ) | ✓ | ✓ | 0 |
| Mixpanel | No OAuth app | OAuth guide (P1) for Mixpanel's **MCP server**, which clients join through Dynamic Client Registration (docs.mixpanel.com/docs/mcp); says there is no console to register an app, and names service accounts as the data-API alternative | ✗ | ✓ | 0 |
| Amplitude | No OAuth app (hedge accepted) | No OAuth app: PAT, API keys; points to Amplitude's MCP server for OAuth | ✓ | ✓ | 0 |
| Webflow (control) | OAuth app needed | OAuth guide (P5), client ID + secret from a Data Client app | ✓ | n/a | 0 |
| **Total** | | | **3 / 4** | **3 / 3** | **0** |

**Mixpanel: the key was incomplete, the guide has a real flaw.** Mixpanel's own docs (read by the agent) publish an OAuth path for its MCP server with self-registration, so "no OAuth app" is no longer the whole answer; the key did not anticipate it and the verdict is scored a miss as frozen. Not confident-wrong: every OAuth claim quotes Mixpanel's docs. The flaw: the guide states that no console exists, yet its steps still include **Copy the client ID and secret** and **Add your redirect URL in the console**, plus three near-duplicate "org admin enables MCP" steps. Follow-up: for a self-registration-only (MCP / DCR) provider, drop console-form steps and lead with the MCP box (A40). A Dec 2026 "OAuth apps revoked" report is single-source and correctly shown as unverified (`?`).

Cost $2.02 (4 apps). LE-4 2/4 is expected here: the two no-OAuth guides cite the provider's FAQ and API docs rather than an OAuth page.

## Automatic gates

| ID | Result | Threshold |
|---|---|---|
| LE-3 time to full guide | median 99.1 s, max 159.6 s | median ≤ 120 s, max ≤ 280 s |
| LE-4 official source | 2 / 4 | 8 / 8 |
| LE-5 audience branches | 4 / 4 | 8 / 8 |
| LE-6 invented URLs | 0 | 0 |
| LE-2 invented numbers | 0 candidates to grade | 0 confirmed |
| LE-10 time to first section | median 58.1 s | median ≤ 70 s (reported) |
| LE-11 cost per guide | median $0.5, total $2.02 | median ≤ $0.60 (reported) |
| LE-12 partial or failed | 0 | 0 (reported) |

## Invented-number candidates (LE-2)


## Runs that stopped


## Rule notes


## Timeline (agent v2, eval.md §12)

| App | Steps | Your agent | Done for you | Console steps with path, link or expected result | Times: source / measured elsewhere / estimate | Blockers / pitfalls | Code |
|---|---|---|---|---|---|---|---|
| OpenWeatherMap | 3 | 33 % | 0 % | 0 % | 0 / 0 / 3 | 0 / 0 | no |
| Mixpanel | 17 | 12 % | 12 % | 58 % | 0 / 3 / 14 | 3 / 8 | yes |
| Amplitude | 3 | 33 % | 0 % | 0 % | 0 / 0 / 3 | 0 / 0 | no |
| Webflow | 20 | 15 % | 10 % | 56 % | 0 / 3 / 17 | 3 / 9 | yes |