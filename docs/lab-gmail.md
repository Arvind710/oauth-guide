# Lab: a timeline guide for Gmail (prototype)

Status: prototype for review · Route `/lab/gmail` (noindex, not linked) · Branch `lab-gmail-redesign` · 2026-12-06

> **Summary.** This is a new guide format, tried on a copy of the Gmail guide. The library guides, the pipeline and production are unchanged.
> - It shows one end-to-end timeline, from deciding the path to an approved app, with a system diagram on top.
> - Each step is labelled *done for you*, *your agent can do this* or *only you*.
> - The guide generates code and drafts, and gives task prompts that the developer hands to their own browser or coding agent.
> - Composio content is excluded.
> - A hands-on run on 2026-12-06 tested the console path and all three generated code variants end to end ([log](evidence/hands-on/google-lab.md), LG1–LG13).
>
> Decision needed: replicate the format to the other four guides and to live generation, or revise first.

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
