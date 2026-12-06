# Product decisions

How oauth-guide was built: a product process in 16 steps, hands-on tests in four provider consoles, a fact-check of 50 library claims and a live evaluation on 8 apps kept back from tuning. Misses are reported as misses.

After review, the library guides moved to a timeline format: questions about your app, then only the steps you need, each with its time, who does it and the fix for each known problem, rebuilt from hands-on runs in each provider's console ([guide-format.md](guide-format.md)).

## The process: 16 steps, each ending in a decision

The steps run from context and goals through the developer journey, segments, hypotheses and hands-on tests to the solution and its measurement. The decisions that shaped the product (source: [product.md](product.md#decision-log)):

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

## Hypotheses, tested in the consoles

Source: [product.md](product.md#10-hands-on-tests).

| # | Hypothesis | Result | Evidence |
|---|---|---|---|
| H1 | Review requirements are **invisible at creation time**. | **Confirmed [T].** Google says only "you *may* need to verify" when choosing the audience; Verification Center says "not required" in Testing **even with a restricted scope configured**. The wall appears only when someone outside the test list connects. | GC1, GC5, GC9 |
| H2 | **Scope choice silently decides the path**. | **Confirmed [T].** One app, one screen: `drive.file`/email = non-sensitive, `gmail.send` = sensitive, `gmail.readonly` = restricted. | GC4 |
| H3 | **Off-console prerequisites** are the long pole, not the console. | **Confirmed [T].** Google: Publish disabled until branding (homepage, privacy policy, authorized domain) is complete. Microsoft: a personal account **cannot register an app at all** ("creating applications outside of a directory has been deprecated"). | GC6, M1 |
| H4 | Providers **don't publish reliable timelines**. | **Confirmed [S/D].** Docs say "several weeks"; reports describe silence for weeks to months. | S6, S7, DR11, R3 |
| H5 | The **customer-admin gate** is invisible from the developer's side until a customer is blocked. | **Supported [S/D], not tested.** No tenant or org available. A related wall was tested: Google's test-user list blocks everyone else with a 403. | DR9, DR10, S9, S14, GC9 |
| H6 | **Self-serve providers really take minutes** (P1). | **Confirmed [T].** GitHub 2 min, Notion 3 min, no review. | GH1–GH4, N1–N3 |
| H7 | **Composio wiring errors** (callback URI, API not enabled) cost a cycle. | **Partly confirmed.** v1/v3 inconsistency is real [S]; the v3 callback is live (it answered the cancelled flows with "Invalid state") [T]; v1 untested. **New [T]:** registering the Composio callback in Google auto-adds `composio.dev` as an authorized domain, which the developer cannot verify. | GC3, GH5, N4 |
| H8 | **An agent can do most console data entry**; humans are needed for login, MFA/CAPTCHA, legal acceptance, domain verification and submission. | **Confirmed [T].** The agent filled every form; humans were needed for sign-in, terms/policy acceptance, account choice and tenant creation. | all attempts |
| H9 | **Public docs contradict each other** (caps, fees, timelines). | **Confirmed [S/?].** Xero caps (5 vs. 25), Salesforce fee, Composio callback (v1 vs. v3). | step 6 sources |

## Hands-on evidence

An agent drove each console in a browser; a person handled sign-ins, terms and account choice. Nothing was submitted for review, no consent was granted and no secret was recorded. Screenshots are cropped to remove account details. Source: [evidence/README.md](evidence/README.md).

### [GC1](evidence/hands-on/google.md#gc1) · Google · The review requirement is not visible at creation

![GC1: The review requirement is not visible at creation](evidence/screenshots/gc1.png)

Choosing the External audience says only that you "may need to verify your app". Nothing at this point says which scopes or audiences trigger review.

### [GC2](evidence/hands-on/google.md#gc2) · Google · An "AI-powered agent" client option exists

![GC2: An "AI-powered agent" client option exists](evidence/screenshots/gc2.png)

The OAuth client form has a "Use this client for an AI-powered agent" checkbox, aimed at clients using Google's MCP tools. Google advises separate clients for agent and standard features. Its effect on review was not tested.

### [GC3](evidence/hands-on/google.md#gc3) · Google · Registering Composio's callback adds `composio.dev` as an authorized domain

![GC3: Registering Composio's callback adds `composio.dev` as an authorized domain](evidence/screenshots/gc3.png)

Brand verification requires proving ownership of the authorized domains in Search Console, which a Composio customer cannot do for `composio.dev`. Composio documents an optional callback forwarder on your own domain (white-labelling page, [S5](evidence/sources.md)); support for Google is not stated there. Inferred, not tested: with a forwarder, the authorized domain becomes yours and can be verified.

### [GC4](evidence/hands-on/google.md#gc4) · Google · Scope choice sets the tier

![GC4: Scope choice sets the tier](evidence/screenshots/gc4.png)

In the same app, `drive.file`, `email`, `profile` and `openid` showed as non-sensitive, `gmail.send` as sensitive, and `gmail.readonly` as restricted ("Gmail scopes").

### [GC5](evidence/hands-on/google.md#gc5) · Google · "Verification is not required" while Testing

![GC5: "Verification is not required" while Testing](evidence/screenshots/gc5.png)

, even with a restricted scope configured. The Verification Center gives no warning of what publishing will require.

### [GC6](evidence/hands-on/google.md#gc6) · Google · Publish is disabled until Branding is complete

![GC6: Publish is disabled until Branding is complete](evidence/screenshots/gc6.png)

: home page, privacy policy and authorized domains.

### [GC7](evidence/hands-on/google.md#gc7) · Google · Personal accounts have no Internal path, and testers are capped

![GC7: Personal accounts have no Internal path, and testers are capped](evidence/screenshots/gc7.png)

"Make internal" is disabled without an organisation. Test users count toward a 100-user cap for the app's lifetime.

### [GC8](evidence/hands-on/google.md#gc8) · Google · The account chooser names `composio.dev`, not your app

![GC8: The account chooser names `composio.dev`, not your app](evidence/screenshots/gc8.png)

With Composio's callback and an unverified brand, users see "Choose an account to continue to composio.dev".

### [GC9](evidence/hands-on/google.md#gc9) · Google · Non-test users are blocked with a 403

![GC9: Non-test users are blocked with a 403](evidence/screenshots/gc9.png)

"Access blocked: composio.dev has not completed the Google verification process … can only be accessed by developer-approved testers", with `Error 403: access_denied`.

### [GC10](evidence/hands-on/google.md#gc10) · Google · Adding a test user is fiddly

![GC10: Adding a test user is fiddly](evidence/screenshots/gc10.png)

The email must be turned into a chip (press Enter) before Save works. A repeat save showed "Ineligible accounts not added" while the table listed the account.

### [GC11](evidence/hands-on/google.md#gc11) · Google · Even invited testers see a warning

![GC11: Even invited testers see a warning](evidence/screenshots/gc11.png)

"Google hasn't verified this app — You've been given access to an app that's currently being tested. You should only continue if you know the developer that invited you." The default button is "Back to safety". Brief pilot users before they connect.

### [GH1](evidence/hands-on/github.md#gh1) · GitHub · Expiring user tokens are on by default

![GH1: Expiring user tokens are on by default](evidence/screenshots/gh1.png)

"Expire user access tokens" is ticked for a new app, so agents must handle refresh tokens.

### [GH2](evidence/hands-on/github.md#gh2) · GitHub · Usable immediately, with no review

![GH2: Usable immediately, with no review](evidence/screenshots/gh2.png)

Any GitHub user can authorise the app as soon as it is registered. A Marketplace listing is optional. The app belongs to the account that created it; "Transfer ownership" exists, so create it under the company organisation from the start.

### [GH3](evidence/hands-on/github.md#gh3) · GitHub · Users see your app's name and owner

![GH3: Users see your app's name and owner](evidence/screenshots/gh3.png)

The authorise screen reads "Authorize {app name}" by {owner} and lists the scopes, e.g. "Personal user data: profile information (read-only)". Composio's name does not appear in the title.

### [GH4](evidence/hands-on/github.md#gh4) · GitHub · Trust signals show a new app as new

![GH4: Trust signals show a new app as new](evidence/screenshots/gh4.png)

The screen says "Authorizing will redirect to https://backend.composio.dev", "Not owned or operated by GitHub", "Created less than a day ago" and "Fewer than 10 GitHub users".

### [GH5](evidence/hands-on/github.md#gh5) · GitHub · Cancelling returns to Composio with "Invalid state"

![GH5: Cancelling returns to Composio with "Invalid state"](evidence/screenshots/gh5.png)

This is expected when the flow was not started by Composio.

### [N1](evidence/hands-on/notion.md#n1) · Notion · Pick OAuth, not an API token, for an agent with many users

![N1: Pick OAuth, not an API token, for an agent with many users](evidence/screenshots/n1.png)

An API token is workspace-scoped (one workspace) and not eligible for the Marketplace. OAuth is user-scoped, works across workspaces and is eligible. The development workspace cannot be changed later.

### [N2](evidence/hands-on/notion.md#n2) · Notion · Usable at once, with capabilities instead of scopes

![N2: Usable at once, with capabilities instead of scopes](evidence/screenshots/n2.png)

The connection is installable in any workspace immediately; a Marketplace listing is optional (status "Unpublished"). The page gives a ready-made authorization URL. Permissions are capabilities (read, update or insert content; comments; user information with or without email), not scope strings.

### [N3](evidence/hands-on/notion.md#n3) · Notion · Users pick the pages the agent can see

![N3: Users pick the pages the agent can see](evidence/screenshots/n3.png)

The consent screen reads "Connect with {connection name}" and has a workspace switcher. Its primary button is "Select pages", not "Allow". The footer says "Make sure you trust {name} (backend.composio.dev)… Notion does not review third party connections." If users select no pages, the agent connects but finds nothing, so tell users what to share.

### [N4](evidence/hands-on/notion.md#n4) · Notion · Cancelling returns to Composio with "Invalid state"

![N4: Cancelling returns to Composio with "Invalid state"](evidence/screenshots/n4.png)

This is expected when the flow was not started by Composio.

### [M1](evidence/hands-on/microsoft.md#m1) · Microsoft · A personal Microsoft account cannot register an OAuth app

![M1: A personal Microsoft account cannot register an OAuth app](evidence/screenshots/m1.png)

- **The error:** AADSTS16000, saying the account from identity provider 'live.com' "does not exist in tenant 'Microsoft Services'… needs to be added as an external user in the tenant first".

## Verification: 50 library claims, checked by hand

Source: [verification.md](verification.md).

| ID | Metric | Result | Threshold |
|---|---|---|---|
| VS-1 | Confident-wrong claims found in the sample | **5** (#4, #43, #44, #46, #47) | reported |
| VS-2 | Confident-wrong claims remaining after corrections and sibling checks | **0** | **0 (gate): met** |
| VS-3 | Verified / verified with note / corrected / unverifiable | 16 / 29 / 5 / 0 (of 50) | reported |
| VS-4 | Confident claims in the sample that were correct | 40 / 45 = **89 %** | ≥ 95 % (target): **missed** |
| VS-5 | Unverifiable claims that were not hedged | 0 | 0 (gate): met |

The five errors cluster. Three (#43, #46, #47) have one cause: Shopify rewrote its authorization page after the guide was written on 2026-12-05. The other two are mis-attributed wait figures, one in Shopify (#44) and one in Gmail (#4). Hands-on (T) claims: 11 of 11 correct. With 45 confident claims the uncertainty is wide; "89 %" means "about 1 in 10 confident claims needed fixing on these guides", not a general rate.

<details>
<summary>All 50 claims: outcome and note (5 corrected)</summary>

| # | Guide · stratum · claim ID | Claim (as published) | Outcome | Note |
|---|---|---|---|---|
| 1 | gmail · path · `v-private-blocked` | [T] A personal account cannot use the Internal path because 'Make internal' is disabled without a Workspace organisation. Use a Workspace organisation, or stay in Testing, or go pub… | **Verified** | — |
| 2 | gmail · path · `v-testing-review` | [T] While the app is in Testing, the Verification Center says verification is not required, even with a restricted scope configured. | **Verified** | — |
| 3 | gmail · time · `v-testing-effort` | [T] Set up the consent screen under Google Auth platform > Branding, create an OAuth client ID, and add test users. The test-user email must be turned into a chip with Enter before … | **Verified** | — |
| 4 | gmail · time · `s-wait-estimate` | [R] A vendor blog says sensitive-scope review (gmail.send, gmail.readonly, gmail.modify) typically takes 2-4 weeks if the submission is complete. Another page from the same vendor s… | **Corrected** | The 4-6 week figure was attributed to a second vendor page that doesn't exist (it is from a forum post), and Google now says sensitive-scope verification "can take up to 10 days". Rewritten with Google's figure first; tag R → S. |
| 5 | gmail · cost · `s-reverify` | [S] Apps requesting restricted scopes must complete re-verification annually. | **Verified** | — |
| 6 | gmail · steps · `s-composio-brand-blocker` | [I] With Composio's callback, brand verification likely cannot succeed for composio.dev, so a production app likely needs your own redirect domain. | **Verified with note** | Google confirms redirect-URI domains must be verified. The blog quote was no longer on the page: re-quoted (drift fix). |
| 7 | gmail · steps · `s-scope-send-avoids` | [I] Using gmail.send instead of a restricted scope likely avoids the security assessment, according to a vendor. | **Verified with note** | Google lists gmail.send as sensitive, not restricted: the hedge could be dropped. Cite the Gmail scopes page. |
| 8 | gmail · usersSee · `s-see-brand` | [S] Non-sensitive-only apps need brand verification if they want to show an app name and logo on the consent screen. | **Verified with note** | Add "for External, published apps". |
| 9 | gmail · composio · `v-own-redirect` | [S] If you use your own app with Composio, register https://backend.composio.dev/api/v3/toolkits/auth/callback as the redirect URI and set the same URL as oauth_redirect_uri in your… | **Verified** | — |
| 10 | gmail · blockers · `b-verif-materials` | [R] Reported: sensitive-scope verification needs verified domains, a public homepage, a privacy policy, a justification for each scope and a demo video. | **Verified with note** | Each item confirmed by Google; cite Google rather than the vendor blog. |
| 11 | github · path · `v-public-review` | [T] No review is needed for a plain OAuth app. Only the optional Marketplace listing is reviewed. New apps show trust signals on the authorise screen: "Not owned or operated by GitH… | **Verified with note** | Third source (a community thread about review times) does not support this claim. |
| 12 | github · path · `v-testing-review` | [S] No review step exists in registration. Clicking Register application is the last step. | **Verified** | — |
| 13 | github · time · `v-private-effort` | [S] The effort is asking an organization owner to approve the app. Members of organizations that enforce SAML SSO may also need to authenticate through their identity provider. | **Verified with note** | Owner approval applies when access restrictions are on (the default for new orgs); the SAML step is conditional. |
| 14 | github · time · `s-org-approval-time` | [?] How long organization owner approval takes is unknown. No source gives a time. | **Verified** | No source gives a time: the hedge is justified. |
| 15 | github · cost · `s-aa-idle` | [S] The refresh token expires after 6 months without use, and the user must then re-authorize. | **Verified with note** | "The user must then re-authorize" is inferred, not stated. |
| 16 | github · steps · `s-pkce` | [S] The state parameter is strongly recommended. PKCE is strongly recommended, and only S256 is supported. | **Verified** | — |
| 17 | github · steps · `s-scope-format` | [S] The scope parameter is a space-delimited list. If you omit it, it defaults to an empty list for users who have not authorized any scopes for the app. | **Verified with note** | — |
| 18 | github · usersSee · `s-u-public-any` | [T] Any GitHub user could authorise a newly registered app at once, with no review step. | **Verified** | — |
| 19 | github · composio · `composio.redirect-uri` | [S] Register https://backend.composio.dev/api/v3/toolkits/auth/callback as the redirect URI in the provider's developer console and set the same URL as oauth_redirect_uri in your Co… | **Verified with note** | Say "supported legacy callback" rather than "still works". |
| 20 | github · blockers · `b-device-disabled` | [S] Device flow is off by default. If it is not enabled in the app settings, the device flow returns device_flow_disabled. | **Verified with note** | "Off by default" is inferred from the opt-in checkbox. |
| 21 | notion · path · `v-testing-review` | [T] No review applies: a public OAuth connection was installable in any workspace immediately after creation. Only a Marketplace listing is reviewed. | **Verified** | — |
| 22 | notion · path · `v-public-trigger` | [S] Choosing the installation scope 'Any workspace' makes a public connection that any workspace can use. Only such connections can be listed on the Marketplace. | **Verified with note** | Cite the overview sentence for "any workspace can use". |
| 23 | notion · time · `v-public-effort` | [?] To list, go to Listings > Connections in the Marketplace listing dashboard, select Publish a connection under Drafts, fill in the details, save, then submit for review. A listin… | **Verified with note** | Every step is stated by Notion: the ? tag was unnecessary. Retagged S. |
| 24 | notion · time · `v-testing-effort` | [T] Create the connection, choose its capabilities on the Configuration tab, then copy the OAuth client ID and OAuth client secret. The workspace you are in becomes the development … | **Verified** | — |
| 25 | notion · cost · `s-rotate-tokens` | [S] Refreshing returns a new access token and a new refresh token, and re-authorization may return a new pair. Save the new values each time. | **Verified with note** | "Save the new values each time" is advice, not a quote. |
| 26 | notion · steps · `s-public-no-review` | [T] A public OAuth connection was installable in any workspace immediately after creation, with no review. | **Verified** | — |
| 27 | notion · steps · `s-composio-legacy` | [S] Composio's Notion toolkit page shows the legacy callback https://backend.composio.dev/api/v1/auth-apps/add. It still works if you use it in both places. | **Verified with note** | Say "supported legacy callback". |
| 28 | notion · usersSee · `s-see-picker` | [S] The page picker only shows pages and databases the user has full access to. | **Verified** | — |
| 29 | notion · composio · `v-needownapp-redirect` | [S] For your own app with Composio, register https://backend.composio.dev/api/v3/toolkits/auth/callback as the redirect URI and set the same URL as oauth_redirect_uri in your Compos… | **Verified with note** | "Must match exactly" is in the page's deployment checklist; cite it. |
| 30 | notion · blockers · `b-invalid-client` | [R] A community report says an invalid_client error at the token exchange usually means the integration was created as Internal instead of Public. This is not confirmed by official … | **Verified with note** | A reply, not the post; the thread lists other causes too. Hedge justified. |
| 31 | outlook · path · `v-review-private` | [S] No Microsoft review is described for a single-tenant app. Users who have not consented are asked to consent after signing in. Some tenants require admin consent and then show AA… | **Verified with note** | The Q&A answer cited is AI-generated; the official troubleshooting page says the same. |
| 32 | outlook · path · `v-trigger-private` | [S] Choosing 'Accounts in this organizational directory only' makes a single-tenant app for users and guests in your own tenant. | **Verified** | — |
| 33 | outlook · time · `v-effort-private` | [S] A tenant admin can fix 'Need admin approval' by selecting 'Grant admin consent for <Organization>' in Enterprise applications. Also check that 'Assignment required' is off or th… | **Verified with note** | "Grant admin consent for <Organization>" wording is only in a Q&A answer; official pages say "perform admin consent". |
| 34 | outlook · time · `v-effort-testing` | [S] Go to Identity > Applications > App registrations > New registration. Leave Redirect URI empty, then add it under Manage > Authentication > Platform configurations > Add a platf… | **Verified with note** | Say "Application (client) ID"; a credential is only for confidential clients. |
| 35 | outlook · cost · `s-after-refresh` | [S] Replace the old refresh token with the newly returned one so refresh tokens stay valid as long as possible. | **Verified** | — |
| 36 | outlook · steps · `s-register-selfservice` | [S] Registration is self-service. The page describes no approval step. | **Verified with note** | "Self-service" is not stated; the page needs the Cloud Application Administrator role. |
| 37 | outlook · steps · `s-check-mpn` | [S] Publisher verification needs a verified Partner Center account (MPN). Use the global Partner ID, because location-specific MPN IDs are not supported. | **Verified with note** | Confirmed by official pages ("location Partner One IDs aren't supported"); cite them, not the Q&A thread. |
| 38 | outlook · usersSee · `s-users-public` | [R] Apps that read mail need admin consent in most tenants, so many users may be asked to get an admin to approve. | **Verified with note** | Microsoft's recommended default excludes Mail.Read from user consent, but another page says users can consent to mailbox access by default: drop "most tenants". |
| 39 | outlook · composio · `v-own-app-redirect` | [S] If you use your own app with Composio, register https://backend.composio.dev/api/v3/toolkits/auth/callback as the redirect URI and set the same URL as oauth_redirect_uri in your… | **Verified with note** | As #29. |
| 40 | outlook · blockers · `b-register-role` | [S] The least privileged role that can register an app is Cloud Application Administrator. | **Verified with note** | Scoped to the steps in that article. |
| 41 | shopify · path · `v-review-testing` | [S] Custom distribution needs no approval, and it covers installs on dev stores. Dev stores let you install and test apps on any plan without risk to a live store. | **Verified with note** | Since 2026-11-20 a custom app needs an IP allowlist before installing outside your organisation; worth adding. |
| 42 | shopify · path · `v-trigger-private` | [S] You move here when you install the app on a live store with custom distribution: one store, or several stores in the same Plus organization. | **Verified with note** | Wording only. |
| 43 | shopify · time · `v-effort-testing` | [S] Partner staff need the 'Build and manage apps' permission to create apps and the 'Development stores' permission to create dev stores. Add the redirect URL as an allowed redirec… | **Corrected** | Redirect URLs are now set in the **Dev Dashboard** ("Partner Dashboard" is gone). Rewritten and re-quoted. |
| 44 | shopify · time · `s-est-review` | [S] Reported waits vary: a Shopify staff reply gave about 30 days, a Shopify post gave 1 to 1.5 months as an example, and Shopify's confirmation email says up to 2 weeks, which deve… | **Corrected** | Developer posts were attributed to Shopify, and forum-only figures were tagged S. Rewritten with dates and authors; tag S → R. |
| 45 | shopify · cost · `s-aa-audit` | [S] An app might be selected for an audit, with required changes based on the App Store requirements. | **Verified** | — |
| 46 | shopify · steps · `s-callback-checks` | [S] Reject the callback if any security check fails: nonce and cookie match, valid hmac, and a shop hostname that ends in myshopify.com and contains only a-z, 0-9, periods and hyphens. | **Corrected** | Cited quote gone; no cookie check is documented and the shop pattern allows no periods. Rewritten to the current checks. |
| 47 | shopify · steps · `s-app-url` | [S] On install, Shopify sends a GET request to the App URL set in the Partner Dashboard, with shop, timestamp and hmac query parameters. | **Corrected** | No install-time GET to the App URL is documented; the parameters arrive on the redirect_uri callback. Rewritten. |
| 48 | shopify · usersSee · `s-see-private` | [I] The store owner receives an install link from you and authorizes the requested permissions on a grant screen. | **Verified with note** | Grant-screen quote gone; re-quoted to "permissions prompt" (drift fix). |
| 49 | shopify · composio · `b-composio-legacy` | [S] Composio's Shopify toolkit page shows the legacy callback https://backend.composio.dev/api/v1/auth-apps/add, which still works if you use it in both places. | **Verified with note** | Confirmed; say "supported legacy callback". |
| 50 | shopify · blockers · `b-rejection-resubmit` | [R] One developer was blocked from resubmitting until a set date after a rejection over an Account UI Extension block that did not appear on the customer account page. | **Verified with note** | Write "a developer reported"; Shopify's cooldown mechanism is official. |

</details>

### Sibling checks

| Trigger | Check | Result |
|---|---|---|
| #4 wait figure | Every wait claim in the library (verdict `wait`, step `estTime`, `leadTime`) re-read against its sources | **Gmail:** `v-public-wait` said Google gives no figure; Google now says sensitive-scope verification takes up to 10 days and restricted-scope verification several weeks. Corrected. `b-review-wait` repeated the misattributed 4-6 weeks. Corrected. **Shopify:** `v-wait-public` attributed a developer's 1-1.5 months to Shopify. Corrected. GitHub, Notion, Outlook: wait claims match their sources. |
| #43, #46, #47 Shopify page rewrite | `pnpm check-quotes` over all 901 cited quotes | 68 quotes missing before fixes: **47 Shopify** (authorization page rewritten), **15 Gmail** (two vendor blogs rewritten), 3 GitHub (reworded, same meaning), 3 Outlook (checker bug, fixed). All re-sourced or corrected. Two further material errors found: Shopify `s-token-lifetimes` / `b-token-expiry` said offline tokens last while the app is installed, but **apps created on or after 1 December 2026 must use expiring offline tokens** (1 hour, with a refresh token); and `b-hmac-verify` verified the hmac on an App URL request that is no longer documented. Both corrected. |
| #44 forum figures tagged S | Every claim in the library whose only sources are forum posts | Shopify `s-est-review` retagged R; others were already R. |
| #23 unnecessary `?` | — | No sibling: hedges elsewhere are justified (see #14, #30). |

## Live evaluation: 8 held-out apps, run once

The answer key was written from official pages and committed before the run; the apps were never used for tuning. One gate was missed and is reported with its diagnosis and fix, not re-run. Source: [eval-results/2026-12-06-heldout.md](eval-results/2026-12-06-heldout.md).

| ID | Result | Threshold |
|---|---|---|
| LE-1 pattern correct | **7 / 8** (Salesforce: P5, key P4; the admin-install requirement since September 2025 was not found) | ≥ 7 / 8 (gate): **met** |
| LE-2 invented numbers | **1** (Xero `s-partner-conflicts`) | 0 (gate): **missed** |
| LE-7 review per stage | **19 / 22** (Jira public, Zoom private, Linear public hedged as unknown where the key says No; no wrong yes/no) | ≥ 20 / 22 (target): missed by one |
| LE-8 confident-wrong in verdicts and must-mention facts | **0** | 0 (target): met |
| LE-9 must-mention facts | **20 / 24 = 83 %** | ≥ 80 % (reported): met |

| ID | Result | Threshold |
|---|---|---|
| LE-3 time to full guide | median 114.3 s, max 130 s | median ≤ 120 s, max ≤ 280 s |
| LE-4 official source | 8 / 8 | 8 / 8 |
| LE-5 audience branches | 8 / 8 | 8 / 8 |
| LE-6 invented URLs | 0 | 0 |
| LE-2 invented numbers | 14 candidates graded: 13 supported, 1 invented (Xero `s-partner-conflicts`); hand scan of hyphenated quantities: 0 more | **1: gate missed** |
| LE-10 time to first section | median 72.5 s | median ≤ 70 s (reported) |
| LE-11 cost per guide | median $0.8, total $6.244 | median ≤ $0.60 (reported) |
| LE-12 partial or failed | 0 | 0 (reported) |

### The missed gate

| Step | Result |
|---|---|
| Diagnose | Xero `s-partner-conflicts` reports a figure ("25 connections") from blogs it doesn't cite; the Opus judge passed it. The same failure appeared on the development set (Spotify `s-submit-wait-reports`, "10-day"), and the detector missed that one because it didn't read hyphenated quantities. |
| Fix | After the judge, a code pass (`hedgeUnsupportedNumbers`, `lib/agent/selfcheck.ts`) checks every confident claim's numbers against its quotes and basis. If a research note from a page the claim already cites contains the number, that quote is added; otherwise the claim is hedged to `?`. The detector now reads "10-day" and spelled-out numbers in quotes ("five users"). |
| Verify | `tests/agent/number-pass.test.ts` reproduces both cases (hedged) and the common true case (Slack "28 days": re-quoted, stays `S`). Replaying the pass on the recorded guides without notes, its worst case, leaves 0 candidates in both sets but would hedge 13 held-out claims, 12 of them true; with notes the true ones are re-quoted instead. That split can only be measured on a new run. |
| Second held-out run | Not made. Remaining budget is $3.81, short of a full run (~$6.2). If run later, it is reported as "after fixes" next to this result, never replacing it. |

### Copilot grounding check

Source: [eval-results/2026-12-06-copilot.md](eval-results/2026-12-06-copilot.md).

| ID | Metric | Result | Threshold |
|---|---|---|---|
| CG-1 | Covered questions answered with an expected claim cited | **5 / 8** | ≥ 7 / 8 (gate) |
| CG-2 | Uncovered questions answered "not covered" with a research offer | **4 / 4** | 4 / 4 (gate) |
| CG-3 | Stage statements mapped to the expected state | **2 / 3** | ≥ 2 / 3 (reported) |
