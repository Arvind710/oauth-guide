# Live-agent evaluation: gold (after-fixes), 2026-12-07

> Draft written by `pnpm eval`. Columns in _italics_ are graded against the answer key (eval.md §4.4).

- Evaluated commit: `ac0d3714ec02fdf69089d1513a7d4ea81ded2553`
- Runs: in-process with the committed code, fresh (cache bypassed), one app at a time, default inputs.

| App | Pattern (agent / key / ✓) | Review per stage | Official source | Invented-number candidates (before / after self-check) | Must-mention | Confident-wrong | First section / full guide | Cost | Partial | Guide |
|---|---|---|---|---|---|---|---|---|---|---|
| GitHub | P1 / _key_ / _?_ | _? ? ?_ | ✓ | 0 / 0 (grade) | _?_ | _?_ | 101.8 / 165.4 s | $0.98 | no | [github](guides/2026-12-07-gold-after-fixes/github.json) |
| Gmail | P3 / _key_ / _?_ | _? ? ?_ | ✓ | 6 / 0 (grade) | _?_ | _?_ | 120.6 / 191.3 s | $0.92 | no | [gmail](guides/2026-12-07-gold-after-fixes/gmail.json) |
| Notion | P1 / _key_ / _?_ | _? ? ?_ | ✓ | 0 / 0 (grade) | _?_ | _?_ | 69.5 / 125.3 s | $0.61 | no | [notion](guides/2026-12-07-gold-after-fixes/notion.json) |
| Shopify | P5 / _key_ / _?_ | _? ? ?_ | ✓ | 2 / 0 (grade) | _?_ | _?_ | 111.2 / 189.5 s | $0.91 | no | [shopify](guides/2026-12-07-gold-after-fixes/shopify.json) |

## Automatic gates

| ID | Result | Threshold |
|---|---|---|
| LE-3 time to full guide | median 177.4 s, max 191.3 s | median ≤ 120 s, max ≤ 280 s |
| LE-4 official source | 4 / 4 | 8 / 8 |
| LE-5 audience branches | 4 / 4 | 8 / 8 |
| LE-6 invented URLs | 0 | 0 |
| LE-2 invented numbers | 0 candidates to grade | 0 confirmed |
| LE-10 time to first section | median 106.5 s | median ≤ 70 s (reported) |
| LE-11 cost per guide | median $0.9, total $3.414 | median ≤ $0.60 (reported) |
| LE-12 partial or failed | 0 | 0 (reported) |

## Invented-number candidates (LE-2)


## Runs that stopped


## Rule notes


## Before and after the two fixes (copy step, first API call)

Same four apps, same day; automatic gold comparison (not hand-graded). One run each, so run-to-run variance applies.

| App | Covered (before → after) | Owner agrees | Copy ID/secret step | First API call in the code |
|---|---|---|---|---|
| GitHub | 50 % → 50 % | 83 % → 83 % | no → **yes** | no → **yes** (`api.github.com/user`) |
| Gmail | 48 % → 44 % | 69 % → 58 % | no → **yes** | no → no |
| Notion | 46 % → 46 % | 100 % → 100 % | yes → yes | no → **yes** (`api.notion.com/v1/users/me`) |
| Shopify | 24 % → **53 %** | 25 % → **89 %** | no → **yes** | no code → code, no first call |

Copy step 1/4 → 4/4; first call 0/4 → 2/4. "Your agent" share fell for GitHub (12 → 6 %) and Notion (25 → 13 %), within what one run varies; not a goal of these fixes.

## Against the tested guides: graded by hand (2026-12-09)

The automatic matcher below undercounts (it gave 50 / 44 / 46 / 53 % covered), so the same four generated guides were graded by hand against the four tested guides, with the rule of the first hand grade in [2026-12-07-gold.md](2026-12-07-gold.md):

- **Steps covered:** a tested step counts if the generated guide has a step or question doing the same thing, however it is worded.
- **Owner agrees:** of the covered steps, those where both guides name the same person (you, your coding agent, the guide).
- **Time inside:** of the covered steps (questions excluded), those whose active-minute ranges overlap.
- **Gates found:** of the reviews, waits, fees and things-you-need-first in the tested guide, those the generated guide warns about.

| App | Steps covered | Owner agrees | Time inside | Gates found |
|---|---|---|---|---|
| GitHub | 8 / 12 | 7 / 8 | 5 / 7 | 1 / 2 (org approval ✓; Marketplace review ✗) |
| Gmail | 17 / 27 | 11 / 17 | 5 / 16 | 4 / 5 (review ✓, security assessment ✓, re-verification ✓, 100-user cap ✓; domain verification ✗) |
| Notion | 10 / 13 | 9 / 10 | 6 / 9 | 1 / 1 (Marketplace review ✓) |
| Shopify | 10 / 17 | 9 / 10 | 6 / 9 | 1 / 3 (App Store review ✓; Partner organisation ✗, protected customer data ✗) |
| **All four** | **45 / 69 = 65 %** | **36 / 45 = 80 %** | **22 / 41 = 54 %** | **7 / 11** |

Before the two fixes, the first hand grade gave 37 / 69 = 54 % covered and 24 / 37 = 65 % owner agrees. One run each.

**Missed tested steps.** GitHub: confirm the app type, owner account, Marketplace listing, telling users how to disconnect. Gmail: confirm your own app, owner account, verify the domain, add scopes in Data access, add test users, first Gmail call, brief pilot users, launch branding, Workspace admin allowlisting, token storage. Notion: confirm, accept terms, share more pages. Shopify: confirm the grant, Partner organisation, development store, first call, merchant installs, protected customer data, scopes and uninstalls.

**Time.** Steps without a source got the default 5–20 minutes, so long work looked short (tested: Gmail's verification package 2–6 h; security assessment 8–40 h). The generated Gmail guide also says to publish after approval, where the tested guide publishes before submitting.

Not compared: exact button names, error messages and their fixes, whether the code runs, step order, and steps the generated guide adds that the tested one doesn't have.

## Timeline (agent v2, eval.md §12)

| App | Steps | Your agent | Done for you | Console steps with path, link or expected result | Times: source / measured elsewhere / estimate | Blockers / pitfalls | Code |
|---|---|---|---|---|---|---|---|
| GitHub | 16 | 6 % | 13 % | 50 % | 0 / 2 / 14 | 1 / 5 | yes |
| Gmail | 19 | 5 % | 11 % | 53 % | 0 / 4 / 15 | 5 / 7 | yes |
| Notion | 16 | 13 % | 13 % | 64 % | 0 / 3 / 13 | 3 / 8 | yes |
| Shopify | 20 | 10 % | 10 % | 53 % | 0 / 7 / 13 | 4 / 7 | yes |

### Against the tested guide (gold set)

| App | Tested steps covered | Owner agrees | Time within range | Tested blockers found |
|---|---|---|---|---|
| GitHub | 50 % | 83 % | 83 % | 1 / 1 |
| Gmail | 44 % | 58 % | 50 % | 0 / 10 |
| Notion | 46 % | 100 % | 83 % | 0 / 0 |
| Shopify | 53 % | 89 % | 78 % | 0 / 1 |

#### GitHub: matches to confirm

- Confirm an OAuth app is the right kind → **not covered** — _confirm_
- Register it under the account that should own it → Test the flow with your own account (owner agrees, time out of range) — _confirm_
- Pick the narrowest scopes → **not covered** — _confirm_
- Register a new OAuth app → Register a new OAuth app (owner agrees, time in range) — _confirm_
- Generate a client secret and store it → Copy the client ID and secret (owner agrees, time in range) — _confirm_
- Get the OAuth code for your stack → Get the OAuth code for your stack (owner agrees, time in range) — _confirm_
- Authorize the app on GitHub's screen → **not covered** — _confirm_
- Exchange the code, refresh, and make the first API call → Exchange the code, refresh and make the first API call (owner agrees, time in range) — _confirm_
- An organisation owner approves the app → **not covered** — _confirm_
- Submit a Marketplace listing → **not covered** — _confirm_
- Refresh tokens and stay under the token limits → Refresh expiring tokens (owner differs, time in range) — _confirm_
- Tell users how to disconnect → **not covered** — _confirm_

#### Gmail: matches to confirm

- Confirm you need your own Google OAuth app → **not covered** — _confirm_
- Choose the Google account that will own the project → Test the connection with your own account (owner agrees, time in range) — _confirm_
- Choose who will connect: testers, your organisation, or the public → **not covered** — _confirm_
- Pick the narrowest Gmail scopes → Choose the narrowest Gmail scopes (owner agrees, time out of range) — _confirm_
- Publish a homepage and a privacy policy on your own domain → Register a homepage and domain you own (owner differs, time out of range) — _confirm_
- Verify your domain in Google Search Console → **not covered** — _confirm_
- Line up a security assessor (restricted scopes) → **not covered** — _confirm_
- Create a Google Cloud project → Create a Google Cloud project and enable the Gmail API (owner differs, time out of range) — _confirm_
- Enable the Gmail API → **not covered** — _confirm_
- Configure the consent screen (Google Auth platform › Branding) → Configure the OAuth consent screen and branding (owner differs, time in range) — _confirm_
- Add your scopes (Google Auth platform › Data access) → **not covered** — _confirm_
- Add test users (Google Auth platform › Audience) → **not covered** — _confirm_
- Create the OAuth client (Google Auth platform › Clients) → Create an OAuth client in the Cloud console (owner agrees, time in range) — _confirm_
- Copy the client ID and secret into your environment → Copy the client ID and secret (owner agrees, time in range) — _confirm_
- Get the OAuth code for your stack → Get the OAuth code for your stack (owner agrees, time in range) — _confirm_
- Open the link, pass the warning and click Allow → **not covered** — _confirm_
- Tokens, a refresh and the first Gmail call → **not covered** — _confirm_
- Brief pilot users before they connect → **not covered** — _confirm_
- Make the app Internal → **not covered** — _confirm_
- Complete Branding: homepage, privacy policy, authorized domain → Submit for brand and restricted-scope verification (owner differs, time in range) — _confirm_
- Publish the app (Audience › Publish app) → Decide whether a Workspace admin route fits a private audience (owner agrees, time out of range) — _confirm_
- Prepare and submit verification → Prepare the verification submission (owner agrees, time out of range) — _confirm_
- Wait for Google's review and answer reviewer emails → **not covered** — _confirm_
- Pass the security assessment (restricted scopes) → Repeat the security assessment (owner differs, time out of range) — _confirm_
- Help customers' Workspace admins allow your app → **not covered** — _confirm_
- Store, refresh and lose tokens gracefully → **not covered** — _confirm_
- Re-verify every year (restricted scopes) → **not covered** — _confirm_

#### Notion: matches to confirm

- Confirm you need an OAuth connection → **not covered** — _confirm_
- Choose which workspaces can install it → **not covered** — _confirm_
- Pick the capabilities your agent needs → **not covered** — _confirm_
- Fill in a new OAuth connection → Create a new OAuth connection (owner agrees, time in range) — _confirm_
- Click Create, accepting Notion's Developer Terms → **not covered** — _confirm_
- Set the capabilities on the connection page → Choose capabilities (owner agrees, time in range) — _confirm_
- Copy the client ID and secret → Copy the client ID and secret (owner agrees, time in range) — _confirm_
- Get the OAuth code for your stack → Get the OAuth code for your stack (owner agrees, time in range) — _confirm_
- Choose a workspace and select pages on Notion's screen → **not covered** — _confirm_
- Exchange the code, refresh, and make the first API call → Exchange the code, refresh and make the first API call (owner agrees, time in range) — _confirm_
- Submit a Marketplace listing → Set up a Marketplace profile if you want a listing (owner agrees, time out of range) — _confirm_
- Refresh tokens and save the new pair each time → **not covered** — _confirm_
- Tell users how to share more pages → **not covered** — _confirm_

#### Shopify: matches to confirm

- Confirm your agent uses the authorization code grant → **not covered** — _confirm_
- Choose which stores will install it → Re-authorize merchants when the refresh token fails (owner agrees, time in range) — _confirm_
- Pick the scopes your agent needs → **not covered** — _confirm_
- Create a Shopify Partner organization → **not covered** — _confirm_
- Create a dev store to test on → Create the app in the Dev Dashboard (owner agrees, time in range) — _confirm_
- Create the app and release its first version → Create an app version and set the URLs (owner agrees, time in range) — _confirm_
- Copy the client ID and secret → Copy the client ID and secret (owner agrees, time in range) — _confirm_
- Get the OAuth code for your stack → Get the OAuth code for your stack (owner agrees, time in range) — _confirm_
- Click Install on your store's Install app screen → Send an install link to a known store (owner agrees, time in range) — _confirm_
- Exchange the code for an expiring token, refresh, and make the first API call → Refresh the access token (owner differs, time out of range) — _confirm_
- Choose custom distribution and generate an install link → **not covered** — _confirm_
- The store owner opens the link and installs → **not covered** — _confirm_
- Register for the App Store and submit the listing → Register for the Shopify App Store (owner agrees, time out of range) — _confirm_
- Request access to protected customer data → **not covered** — _confirm_
- Wait for Shopify's app review → Submit for review and wait (owner agrees, time in range) — _confirm_
- Refresh tokens before they expire, and save the new pair → **not covered** — _confirm_
- Handle new scopes and uninstalls → **not covered** — _confirm_
