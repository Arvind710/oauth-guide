# Live-agent evaluation: dev (oauth1-retry), 2026-12-09

> Draft written by `pnpm eval`. Columns in _italics_ are graded against the answer key (eval.md §4.4).

- Evaluated commit: `09ed063a33f02b01341d432479be6bada4552234`
- Runs: in-process with the committed code, fresh (cache bypassed), one app at a time, default inputs.

| App | Pattern (agent / key / ✓) | Review per stage | Official source | Invented-number candidates (before / after self-check) | Must-mention | Confident-wrong | First section / full guide | Cost | Partial | Guide |
|---|---|---|---|---|---|---|---|---|---|---|
| Flickr | NOT_OAUTH2 / _key_ / _?_ | _? ? ?_ | ✗ | 0 / 0 (grade) | _?_ | _?_ | 29.7 / 42.1 s | $0.10 | no | [flickr](guides/2026-12-09-dev-oauth1-retry/flickr.json) |

## Graded by hand (2026-12-09): OAuth 1.0a guide on a real app (EC-B16)

First attempt (`2026-12-09-dev-oauth1`) stopped at step 1 ("Could not read the resolve result", $0.07); the retry finished in 42 s for $0.10.

- **Right:** auth type `oauth1` from Flickr's own page (OAuth Core 1.0 Revision A, HMAC-SHA1 only, request_token / authorize / access_token); the short OAuth 1.0a guide (EC-B16): register an app (App Garden), copy the consumer key and secret, sign in once and call `flickr.test.login`, then a launch-review question. No OAuth 2.0 steps, no invented URLs or numbers.
- **Missed:** Flickr's split between non-commercial keys (issued at once) and commercial keys (reviewed by Flickr) is not stated; the guide only asks the reader to check whether apps are reviewed. A gap, not a wrong claim.
- **Confident-wrong:** 0. Most registration details are marked `?` (downgraded) because the fetched pages didn't show the form.
- **Follow-up:** the resolve step failed once on a parse error; worth a retry inside the pipeline.

## Automatic gates

| ID | Result | Threshold |
|---|---|---|
| LE-3 time to full guide | median 42.1 s, max 42.1 s | median ≤ 120 s, max ≤ 280 s |
| LE-4 official source | 0 / 1 | 8 / 8 |
| LE-5 audience branches | 1 / 1 | 8 / 8 |
| LE-6 invented URLs | 0 | 0 |
| LE-2 invented numbers | 0 candidates to grade | 0 confirmed |
| LE-10 time to first section | median 29.7 s | median ≤ 70 s (reported) |
| LE-11 cost per guide | median $0.1043, total $0.104 | median ≤ $0.60 (reported) |
| LE-12 partial or failed | 0 | 0 (reported) |

## Invented-number candidates (LE-2)


## Runs that stopped


## Rule notes


## Timeline (agent v2, eval.md §12)

| App | Steps | Your agent | Done for you | Console steps with path, link or expected result | Times: source / measured elsewhere / estimate | Blockers / pitfalls | Code |
|---|---|---|---|---|---|---|---|
| Flickr | 4 | 50 % | 0 % | 0 % | 0 / 0 / 4 | 0 / 0 | no |