# The timeline guide format

Status: the library guide format since 2026-12-06 (decision A36) · Gmail, GitHub, Notion and Shopify at `/guides/<slug>`; Outlook stays in the earlier format, unlisted · `/lab/<slug>` redirects

> **Summary.** This is a new guide format, tried on a copy of the Gmail guide. The library guides, the pipeline and production are unchanged.
> - It shows one end-to-end timeline, from deciding the path to an approved app, with a system diagram on top.
> - Each step is labelled *done for you*, *your agent can do this* or *only you*.
> - The guide generates code and drafts, and gives task prompts that the developer hands to their own browser or coding agent.
> - Composio content is excluded.
> - A hands-on run on 2026-12-06 tested the console path and all three generated code variants end to end ([log](evidence/hands-on/google-lab.md), LG1–LG13).
>
> Decision (2026-12-06): this format replaces the v1 Gmail guide on the main site and is being replicated to the other four library guides. Live generation stays v1 for now.

## 1. What the page does

| Part | What it shows | Source |
|---|---|---|
| Path picker | Account (personal / Workspace) × audience (testers / organisation / public) × scopes. The tier is derived from the scopes; personal + internal is rejected (GC7). | `components/lab/path-picker.tsx`, `lib/lab/path.ts` |
| Totals | Time to a first working connection, time to launch (work and waiting), time only you can spend, and known blockers. All computed for the chosen path. | `summarize()` |
| Calendar bar | Where the calendar time goes, phase by phase; waiting shown in blue | `system-diagram.tsx` |
| Swimlane diagram | Steps by owner (this guide / your agent / you / Google / customer admin) × phase. Shows time, effort and blocker marks; click a step for detail and a jump link. | `system-diagram.tsx` |
| Timeline | Per step: owner and the reason for it, time with its basis, actions with exact values and copy buttons, screenshots and GIFs, pitfalls with error strings and fixes, the agent task, generated artifacts, and evidence | `timeline.tsx` |
| Inputs | App name, domain, support email, redirect URI, scopes, purpose. Stored in the browser and filled into every artifact and task. | `lab-guide.tsx`, `lib/lab/templates.ts` |
| Generated artifacts | OAuth code (TypeScript, Python, curl), console values, Limited Use text, privacy-policy section, scope justifications, video script, pilot brief, admin note, reviewer reply, DNS record. All pure functions; no model calls. | `lib/lab/templates.ts` |

## 2. Against the brief (NewP points 1–6)

Checked by a walkthrough of the page in Claude in Chrome. Recording: path picker → diagram → step detail → jump to step → screenshot evidence → agent task → code tabs → switching to testers only, which recomputes the totals: 26 → 16 steps, blockers 10 → 2, launch "—".

| # | Ask | Met by | Gap |
|---|---|---|---|
| 1 | A copy of Gmail; the original unchanged; replicate if approved | `data/lab/gmail.json` is built by `scripts/lab/build-gmail.mjs`; `data/library/` is untouched | Replication not started (decision needed) |
| 2 | Retire Composio, reversibly | The builder refuses Composio claims and throws if "composio" appears; a test checks this. The library still has it. | No app-wide switch yet |
| 3 | One end-to-end timeline with links, screenshots and GIFs, and what could go wrong | 27 steps, 6 phases, 72 claims. 17 screenshots and 4 GIFs from the hands-on run. Each step lists its pitfalls. | Launch steps (verification, CASA) are sourced, not tested: no app was submitted |
| 4 | An interactive diagram with prerequisites, time and effort per step and in total, blockers and fixes | Picker, totals, calendar bar, swimlanes, detail panel, prerequisites list | Times outside the hands-on steps are estimates; each says so in its basis |
| 5 | Automate grunt work: code, emails, drafts | 3 code variants and 9 text artifacts; agent tasks for 8 console steps, each with a stop rule before terms, Allow, publish, review and secrets | The server never acts in accounts (by design); automation runs in the developer's own agent |
| 6 | Use Claude in Chrome for discovery and testing | The console path was driven by Claude in Chrome; the person did only the policy, account choice, secret and Allow. The walkthrough of this page used it too. | — |

## 2a. Round 2: review feedback (2026-12-06)

| # | Feedback | What changed | Where |
|---|---|---|---|
| 1 | Add the guide copilot | A copilot dock as on v1 guides. It knows the step you're on, can open a step, match an error, or fill a draft, and answers only from this guide's claims (same grounding check as v1). No research or re-tailoring. | `components/lab/lab-copilot.tsx`, `lib/lab/copilot.ts`, `app/api/lab/copilot/route.ts` |
| 2 | "On this page" on the left | Sticky list of the page's parts and every step on your path, by phase. Shows done ticks, blocker marks, the part in view, and the step you're on. | `components/lab/lab-toc.tsx` |
| 3 | The share menu; connecting a coding agent | Copy page as Markdown for your path and details; View as Markdown (`/lab/gmail.md`); Open in Claude, ChatGPT or Perplexity; download or copy the **agent runbook**. **Connect your coding agent (MCP)**: Claude Code command, JSON config for VS Code, Cursor or any MCP client, then what to ask it. New MCP tool `get_setup_tasks` returns the steps for a path with owners, filled tasks and stop points. | `components/lab/lab-share.tsx`, `lib/lab/markdown.ts`, `lib/mcp/tools.ts` |
| 4 | Error lookup belongs to the copilot | Hidden from the header on `/lab` pages (CSS only; the rest of the site is unchanged). A pasted error is matched against the guide's pitfalls in the browser, with no network call (checked). The model is called only if nothing matches, or if you ask again. MCP `find_error` also searches timeline guides. | `lib/lab/help.ts`, `components/lab/step-help.tsx` |
| 5 | Help people finish | Each step is one line until opened; the first unfinished step opens and is marked "You are here"; the number or title toggles any step; Expand all / Collapse all. Each step ends with **Did it work?**, showing what you should see: "Yes, I see that" ticks it and opens the next; "No, something else" opens help for that step. A sticky "Now: step N" bar has progress and **Share progress** (a link that restores it). | `components/lab/timeline.tsx`, `lab-context.tsx`, `lab-guide.tsx` |
| 6 | Not only Claude in Chrome | Every task has **Send to your agent**: copy as a prompt (any agent); open in Claude or ChatGPT; a Claude Code command (shell-quoted); or a request for an MCP-connected agent. The whole path is available as one runbook. Wording names browser agents only as examples. | `components/lab/agent-handoff.tsx`, `lib/lab/handoff.ts` |

Checked in Chrome on a local production build:
- the three-column layout and the TOC jump;
- "Mark done" moving to the next step;
- two pasted errors matched with no `/api/` request;
- a match's "Step 12" link opening the step;
- the hand-off menu, the step help and the share menu.

On the preview, one paid copilot question ("My testers see a warning that Google has not verified the app…") came back in three model calls. It opened the consent step, filled the pilot-user brief, and answered with five citations, all from this guide. Estimated cost about $0.08.

The v1 copilot, share menu and MCP tools keep their behaviour; their tests pass unchanged, except the tool list, which gains `get_setup_tasks`.

## 2b. Round 3: a calmer page for a tired reader (2026-12-06)

| Feedback | What changed |
|---|---|
| Side panels crowd the guide | "On this page" and the copilot each have a close button; the page remembers the choice. The copilot starts closed, as an "Ask the copilot" button, and opens by itself when a step asks it. The guide takes the freed width. |
| "Copy page" placement | Right of the title, as in Notion's developer docs. |
| "Prototype · new guide format · reviewed …" | It was a note for us. To a developer it reads as "unfinished, maybe wrong", and the format is irrelevant to them. Replaced with "Checked step by step in Google's console on 6 December 2026": the one fact they need, that the steps match today's screens. The page stays unlisted and `noindex`. |
| Title and the line under it | Title: "Let your users connect their Gmail to your app". Under it, one plain paragraph: what makes this hard (forms, a review that can take weeks, traps that cost days), what the guide does about it, how the developer and their agent split the work, and what to do first. Then "Skip to the steps" (or "Go to your next step" on return). |
| "Your path" | Now "Start here: three questions about your app", with the questions worded as questions. The line under it says the answers decide which steps you need, and that the map, times and step list change to match. "Path" no longer appears in the page's own text. |
| Diagram detail out of sight, key disappearing | Now "Your steps on one map", with "Point at or tap a step for details". Resting the mouse 400 ms on a step opens a card beside it; a quick pass opens nothing, and moving onto the card keeps it open. Click or tap pins it; Escape or × closes it. The card has "Go to step N". The key sits above the map and stays put. |
| "Before you begin" and "Your details" | "Have these ready": each item opens in place to show why you need it and how to get it (step, owner, time, first action), with "Full instructions: go to step N". "Your app's details": says why to fill it in; open with an "These are examples" nudge until changed, then folded to one line with Edit. |

Checked in Chrome on a local production build:
- closing and reopening both panels, kept after reload;
- a quick pass over a step (no card), a rest (card beside the step), moving onto the card, and "Go to step 10" (opened, title in view);
- the key stays visible;
- a "Have these ready" item opening in place;
- details folding after an edit;
- the title row wrapping in a narrow window.

The copilot as a bottom sheet on a narrow screen was not re-checked visually; its code is unchanged apart from the open state.

## 2c. Round 4: a header you take in at a glance (2026-12-06)

The round 3 header asked the reader to read one five-sentence paragraph. It was replaced after a mock in Chrome, compared with Notion's and Stripe's doc headers.

| Part | Now |
|---|---|
| Line above the title | "Gmail · Google OAuth · ✓ Tested in Google's console, 6 Dec 2026" |
| Under the title | One line on what you end up with (`tagline` in the data) |
| Actions | Copy page ▾ · **Hand the setup to your agent** ▾ (runbook and MCP, moved out of the Copy page menu) · **Ask a question** (opens the copilot) |
| Three figures | Time to a first connection (rounded; the exact range on hover), time to launch, and steps that need you. Computed by `keyFigures()` from the answers: testers only shows "No review". They replace the map's totals tiles, so nothing is shown twice. |
| Last | What you need, and how the page works (`intro`), then "Start at step 1" or "Continue at step N" |

Checked in Chrome on a local production build: the header, the agent menu, "Ask a question" opening the copilot, and the figures changing for testers only and organisation only.

## 2d. Gmail becomes the main guide (2026-12-06)

| Surface | Now |
|---|---|
| `/guides/gmail` | The timeline guide. `/lab/gmail` and `/lab/gmail.md` redirect permanently. |
| `/guides/gmail.md`, MCP `get_guide` | The timeline Markdown for the default answers; `?runbook` gives the agent runbook. |
| Link preview | Headline, tagline, and an image with the three key figures. |
| Error lookup (header, `/api/errors`, copilot, MCP `find_error`) | Gmail errors come from the timeline guide's known problems and link to the step. The v1 Gmail guide is left out of lookups. |
| Earlier version | `/guides/gmail/v/01M93W36MRZWFBNBSA1DXHZSYC` still renders the v1 guide, Composio section included, with "You are viewing an earlier version". |
| Health job | Staleness and quote checks read the timeline guide's claims when one exists (`--v1` forces the old file). |
| Gap | The v1 per-section feedback buttons have no equivalent yet on timeline pages. |

## 2e. The format is no longer Google-shaped (`lab-2`, 2026-12-06)

Each guide's data now defines what was hard-coded for Google, so GitHub, Notion, Shopify and Outlook can use the same page.

| Was fixed in code | Now in each guide's data |
|---|---|
| Three questions: Google account, audience, scopes | `questions`: any number, single or multiple choice; step filters (`when`) name question IDs |
| Scope tiers (non-sensitive, sensitive, restricted) | `rating`: the rated question, its levels in order, what each means, and when it doesn't apply |
| "Internal needs a Workspace" rule | `invalid`: answer combinations that can't happen, with why |
| "No review" for testers; "to launch publicly" | `launch`: when there is nothing to launch, and how the launch is named |
| App name, domain, support email, redirect URI, purpose | `fields`: the details the guide asks for (appName and redirectUri required) |
| Google OAuth code (TypeScript, Python, curl) | `oauth`: endpoints (with `{{field}}` placeholders, e.g. a shop domain), env prefix, PKCE, client authentication (body or Basic), form or JSON token body, refresh tokens, extra authorize parameters, the first API call |
| Nine Google drafts in code | `drafts`: text templates with `{{field}}` placeholders and scope lists |
| "Google" lane and "Tested in Google's console" | The provider's name; `testedHandsOn` switches to "Checked against {provider}'s docs" |

**Gmail is unchanged.** A golden file written by the old code (`tests/lab/golden/gmail.json`) is compared with the new code for:
- all 42 answer combinations (steps, totals, figures);
- two sets of details (all three code files and all nine drafts, byte for byte).

All match. The loader also checks cross-references (filters name real questions and options, every step's drafts exist, and so on), so a bad guide fails the build.

The browser keeps answers and details under new keys, so details typed into the prototype before this change show the examples once.

## 2f. GitHub, the second timeline guide (2026-12-06)

Built by `scripts/lab/build-github.mjs` from the reviewed GitHub library guide (Composio excluded) and a hands-on run ([log](evidence/hands-on/github-lab.md), LGH1–LGH11). Shared builder helpers are in `scripts/lab/lib.mjs`.

| | |
|---|---|
| Questions | Who owns the app; whether organisations' repositories are involved; Marketplace listing; scopes |
| Review | None for the app. Organisation approval is a customer-admin step with a forwardable note; Marketplace review is optional |
| Tested | Registration (50 s with an agent driving), consent, the TypeScript and Python code unchanged (tokens, refresh, `GET /user`), consent skipped on a second run, an unregistered redirect URI, and token errors |
| Changed by the run | Form names (New OAuth app, a Redirect URIs list with wildcard matching); token expiry on the form, then under Optional features; the redirect error users see is a warning page, not `redirect_uri_mismatch`; token errors come with HTTP 200; the secret stays on the page until reload |
| Not tested | Organisation approval (no restricted organisation), Marketplace, Device Flow, curl |

The run also found a bug in the generated TypeScript for every guide: after its one callback the server stayed alive on the browser's keep-alive connection and answered the next run (LGH8). It now closes all connections; the Python server no longer prints the one-time code. Gmail's golden file was updated for these lines only.

## 2g. Notion, the third timeline guide (2026-12-06)

Built by `scripts/lab/build-notion.mjs` from the reviewed Notion library guide (Composio excluded) and a hands-on run ([log](evidence/hands-on/notion-lab.md), LNO1–LNO12).

| | |
|---|---|
| Questions | Which workspaces can install it; Marketplace listing; what it does with pages (content and comments capabilities); whether it needs to know who users are (none, names, names and email) |
| Review | None. A Marketplace listing is optional |
| Tested | The New connection dialog (43 s with an agent driving), capabilities, consent with page selection, the TypeScript and Python code (tokens, refresh, `GET /v1/users/me`), a repeat authorization, cancel, an unregistered redirect URI, token errors, deleting the connection |
| Changed by the run | Capabilities start broad (all content, user email) and save as you click, so the guide says what to untick; user information is a single choice, now its own question; `http://localhost` redirect URIs are accepted; the template field is now a checkbox; consent shows on every authorization; the secret can be copied without showing it |
| Not tested | Marketplace, selected-workspace installs, the template option, curl |

Schema additions: `scopeQuestion` (which question feeds `{{scopeNames}}` when there is no rating), option `text` (how an answer reads in `{{answer_<id>}}`), and `oauth.scopeParam`, `oauth.scopeNote` and `oauth.expiresIn`. Notion's token response has no `expires_in` (LNO7): the code printed "undefined" in TypeScript and would have failed in Python; with `expiresIn: false` it prints that new tokens were received. Gmail and GitHub are unchanged.

## 2h. Shopify, the fourth timeline guide (2026-12-06)

Built by `scripts/lab/build-shopify.mjs` from the reviewed Shopify library guide (Composio excluded) and a hands-on run ([log](evidence/hands-on/shopify-lab.md), LSH1–LSH14). It replaces Outlook as the fourth guide: Outlook couldn't be tested (no Microsoft tenant, M1) and stays in the earlier format, unlisted.

| | |
|---|---|
| Questions | Which stores will install it (your dev store; one merchant, custom distribution; many merchants, public distribution); scopes |
| Review | None for dev stores and custom distribution. Public distribution: App Store registration and Shopify's review (reported 2–6+ weeks); protected customer data needs its own approval |
| Owners | All five: the merchant installs from your link (customer admin), Shopify reviews (provider) |
| Tested | Partner organization sign-up, dev store, app and version release, install, the TypeScript and Python code (HMAC and shop checks, expiring token, refresh, GraphQL), a repeat authorization, a token without `expiring=1`, token errors, an unregistered redirect URI, a forged callback, cancel, uninstall and delete |
| Changed by the run | A plain login gets a 401 until you create a Partner organization (address, phone, agreement); app names can't contain "Shopify"; Embed app is ticked by default; creating an app releases a version; the Install screen adds "View staff and contributor data"; without `expiring=1` the API answers 403; token errors are HTML unless you ask for JSON; the callback carries `host`; Cancel sends nothing to the app |
| Not tested | Custom and public distribution, the install link, App Store review, protected customer data, curl |

Schema additions: `oauth.tokenParams` (extra code-exchange fields, here `expiring=1`), `oauth.callbackHmac` and `oauth.callbackShop` (verify Shopify's signed callback and its shop), and `firstCall.body` with dotted response fields (a GraphQL query). URL templates take the `{{shop}}` field. Gmail, GitHub and Notion are unchanged.

## 2i. The home page (2026-12-06)

A first try put a guide-style header (figures, why-lines, folds) on the home page; on review it read like another guide, not a front page. The version below replaced it, and the error lookup, the OAuth primer and a "How it works" strip were removed (user review).

| Part | Now |
|---|---|
| Hero | Centred title "Get your agent's OAuth app set up and approved", one line under it, the search as the main action, and links to the four tested guides |
| Tested guides | Four tiles: the app, its headline, time to connect and to launch for the default answers (`keyFigures`), "Tested in {provider}'s console" |
| Other apps | Guides the research agent wrote (live and sample), kept apart from the tested ones: one line each, newest first, five shown and the rest folded |
| Site header | Logo (home) · theme; on a guide page, **Ask the copilot**. The agent menu and "How it was built" were removed (2026-12-07); the process is in [product-decisions.md](product-decisions.md). | The home page is for finding a guide; agent setup lives on each guide. |
| Site footer | None. llms.txt and MCP are in the agent menu; the repo link goes with the submission. |

Checked in Chrome on a local production build: wide and narrow widths, light and dark themes, the agent menu (Claude Code command copied), and a guide page under the new header.

## 2j. The research agent writes this format (2026-12-07)

Guides the live agent writes now open as timeline guides, not the earlier page (architecture A37). One extra model call after the self-check writes the steps' instructions; code builds the guide from the checked claims and decides what counts as sourced.

| Part | From |
|---|---|
| Questions | Who will connect (the audiences the guide covers) and which scopes; an audience marked Blocked becomes an invalid answer with its way out |
| Phases | Start these now · Set up and connect your first account · Launch (shown for org or public audiences) · Run it in production |
| Owners | Agent → Your agent, developer → You, provider → Provider, customer admin → Customer admin |
| Times | "From the source" only when a cited claim states the numbers; otherwise "Estimate, not measured", with the reason |
| Known problems | The guide's blockers, with their error strings, on the step where they happen |
| Code | Only when the authorize and token URLs appear in the evidence; without a sourced API URL the code stops after the token exchange |
| Labels | "Checked against {provider}'s docs", never "Tested"; no screenshots; Composio left out |

The run page shows the stages with their times, pages read, claims checked x of y, and the steps as they are drafted, then opens the guide.

## 2k. The copilot does things (2026-12-07)

| Change | Now |
|---|---|
| "Stuck?" and "No, something else" | Open the copilot on that step, listing the step's known problems; what you paste is matched against them first, for free. The separate help box is gone. |
| Acting on the page | "I've done step 3", "only my team will use it", "my redirect URI is …", "show me the code", "give this to my agent": the copilot does it, checked first, with Undo. |
| Starters | Change with the step: "Where am I?" (free), "Check my redirect URI" on steps about it, "Show me the code" where the code is, "Give this step to my agent" on agent steps. |
| Memory | The chat survives a reload (kept in your browser), with Clear. |
| Research it | When the guide doesn't cover a question: a short search of official docs and developer reports, self-checked, shown as "Researched, not tested" with sources; the guide itself doesn't change. |

## 2l. Review round, 2026-12-07

| Change | Why |
|---|---|
| Header shows "Ask the copilot" on guide pages; ticking Done moves to the next step; Stuck? sits beside Done; source links open at the quoted sentence (text fragments, with a start-only fallback). | Review feedback a–e. |
| "Start here" and "Your app's details" fold to one line once answered ("Your answers: … · Change"; "Your app's details: examples · Add yours"). "Start at step 1" removed; "Continue at step N" once started. | They took a screen of space on every visit. |
| "Your guide at a glance" (was "Your steps on one map"). The time bar includes the after-launch phase (striped), and "alongside" is computed, not fixed. | Trello's bar showed 3 of 4 phases. |
| Key figures carry an **estimate** mark when more than half of their upper time comes from steps whose basis is "Estimate". | Most times, library included, are estimates; the figures shouldn't look measured. |
| The copilot's step is an optional attachment ("Add a step"), set by Stuck? or chosen; questions need no step. | Like attaching a file in a chat. |
| **Share menu** (2026-12-07): main button **Copy link**; the menu has Copy page as Markdown, **Copy link with my progress** (replaces the "Share progress" button above the steps) and Open in an assistant. "View as Markdown" moved to "Hand the setup to your agent" as the Markdown version for agents. | Rated by when a developer would use each item: the link is the common share; Markdown and progress links serve tickets and handovers; agent-only items sit with the agent hand-off. |
| Home: "Tailor it" removed; the page's three questions do that job. | One place for the questions. |
| **Exact labels (g1):** research keeps the provider's create-an-app page screen by screen (menu path, button and field labels, what appears after), verbatim. Compose may set `where` and `expect` only from the step's cited claims; code drops a path any part of which isn't in them, and an expected result with under 70 % of its words in them. | Agent guides had 2 paths in 33 actions and no expected results. |
| **Forums (h):** pass B reads Stack Overflow, provider forums and GitHub issues for exact error strings and their fixes, from the last two years, dated in the claim and tagged R. Not used for the order of steps. | Errors are where developers get stuck; forums have the exact strings. |
| **Source changed (f1):** the guide page asks `/api/guides/{slug}/health`; if the last check is over a week old, the server re-reads every cited page after responding and records claims whose quote is gone. Those show "source changed since checked" (and "a source has changed" on the step). Unreadable pages don't count. | Guides go stale silently; the weekly GitHub job only reported it. |

## 3. Evidence levels

| Level | Steps |
|---|---|
| Tested hands-on (T, LG1–LG13) | Create project, enable API, branding wizard, scopes, test users, client, consent, code exchange, refresh, first call, `redirect_uri_mismatch` |
| Sourced from Google docs (S) | Homepage and policy rules, domain verification, verification submission, demo video, security assessment, Workspace admin controls, token limits |
| Uncertain | Review durations (ranges from developer reports); whether revocation through the generated curl call takes effect (LG13); behaviour for Workspace accounts (no tenant tested) |

## 4. Findings that changed the guide

| Finding | Change |
|---|---|
| The support email is a dropdown (LG4) | The instruction says to pick your account or a Google Group; the generated values say so |
| After Create, the console opens a different project (LG2) | Check step added, plus a pitfall |
| Scopes need Update and then Save (LG7) | Action and pitfall |
| Test users: the first Save works, a second shows an error (LG8) | Pitfall replaces the earlier "unexplained" note (GC10) |
| The client-created dialog exposes the secret to page-reading agents (LG9) | The agent task now stops at Create; pitfall added |
| Allow is below the fold; missing policy links are announced (LG10) | Consent actions and media |
| PKCE works with a client secret on a Web client (LG11) | Tested claim; generated code keeps both |
| Revoke wasn't confirmed (LG13) | The curl template prints the HTTP status; flagged as uncertain |
| Measured times | Console setup about 7 min of agent time plus about 2 min of the person's; each step's basis says "Measured" |

## 5. How it replicates

- **Library guides.** Write one builder per guide, like `build-gmail.mjs`: reuse the library claims, drop Composio, add phases and owners, then run a hands-on session for screenshots and times. Estimate per provider: about 2 h of work and about 30 minutes of the maintainer's time. Microsoft still needs a tenant.
- **Live guides.** The pipeline would emit `lab-1` JSON instead of v1. Owners, actions and pitfalls come from research; media is optional, since the format renders without it. Times without measurement fall back to estimates with their basis. The page then works without hands-on media, as tested by deleting `media` in a test fixture.
- **Not yet built:** an app-wide Composio switch; an MCP tool returning the agent tasks; pipeline support for `lab-1`.

## 6. Known limits

- Step times outside the console steps are estimates.
- The diagram is wide; on small screens it scrolls horizontally.
- Inputs live in one browser's `localStorage` and are not shared.
