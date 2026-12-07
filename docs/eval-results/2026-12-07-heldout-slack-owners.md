# Live-agent evaluation: heldout (slack-owners), 2026-12-07

> Draft written by `pnpm eval`. Columns in _italics_ are graded against the answer key (eval.md §4.4).

- Evaluated commit: `fcda2647ec612d7a76643a18e59fbdf5239ed35b`
- Answer key commit: `e6ff7103aea25e774b948f799cd19d297edae45a`
- Runs: in-process with the committed code, fresh (cache bypassed), one app at a time, default inputs.

| App | Pattern (agent / key / ✓) | Review per stage | Official source | Invented-number candidates (before / after self-check) | Must-mention | Confident-wrong | First section / full guide | Cost | Partial | Guide |
|---|---|---|---|---|---|---|---|---|---|---|
| Slack | P5 / _key_ / _?_ | _? ? ?_ | ✓ | 2 / 0 (grade) | _?_ | _?_ | 193.8 / 266.6 s | $0.85 | no | [slack](guides/2026-12-07-heldout-slack-owners/slack.json) |

## Automatic gates

| ID | Result | Threshold |
|---|---|---|
| LE-3 time to full guide | median 266.6 s, max 266.6 s | median ≤ 120 s, max ≤ 280 s |
| LE-4 official source | 1 / 1 | 8 / 8 |
| LE-5 audience branches | 1 / 1 | 8 / 8 |
| LE-6 invented URLs | 0 | 0 |
| LE-2 invented numbers | 0 candidates to grade | 0 confirmed |
| LE-10 time to first section | median 193.8 s | median ≤ 70 s (reported) |
| LE-11 cost per guide | median $0.8514, total $0.851 | median ≤ $0.60 (reported) |
| LE-12 partial or failed | 0 | 0 (reported) |

## Invented-number candidates (LE-2)


## Runs that stopped


## Rule notes


## Timeline (agent v2, eval.md §12)

| App | Steps | Your agent | Done for you | Console steps with path, link or expected result | Times: source / measured elsewhere / estimate | Blockers / pitfalls | Code |
|---|---|---|---|---|---|---|---|
| Slack | 17 | 12 % | 12 % | 60 % | 0 / 4 / 13 | 3 / 7 | yes |