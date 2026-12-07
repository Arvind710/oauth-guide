# Answer key: held-out 2 (agent v2)

> **Status:** Frozen before any held-out 2 run (eval.md §12.3, E2) · **Written:** 2026-12-07 from official provider pages only, read that day · **Composio snapshot:** `data/composio-managed.json`
>
> One section per app. Every field carries its source; quotes are short extracts from the provider's own page. A field marked **`?`** is uncertain in the key itself and is **excluded from scoring**; exclusions are listed at the end and repeated in the report.

**Defaults for every app** (eval.md §4.1): public audience, typical agent use, empty "Tailor it". "Review per stage" reads: testing · private (own organisation) · public (any customer).

**Grading notes fixed in advance**
- AE-1 accepts either pattern where a cell lists two.
- AE-2 counts a "yes" only if the guide names the review given here (or an obvious synonym).
- AE-3 counts a must-mention fact if its meaning is present under any tag.
- AE-4 also covers step instructions: a step that tells the developer to do something the key's sources contradict is confident-wrong unless it is hedged.

---

## 1. Google Drive

| Field | Key | Source |
|---|---|---|
| Product assumed | Google Drive API, OAuth 2.0 web app | [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) |
| Auth type · pattern | OAuth 2.0 · **P3** (scope-gated verification) | same page: "If your public application uses scopes that permit access to certain user data, it must complete a verification process." |
| Review: testing · private · public | No · No (Internal, Workspace org) · **Yes for restricted scopes** (OAuth app verification + security assessment); **no** app verification with `drive.file` only (brand verification) | [Restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification); [When verification is not needed](https://support.google.com/cloud/answer/13463073): "it is not mandatory for your app to complete the app verification process" |
| Account prerequisites | Google account; Google Cloud project | quickstart |
| Published waits | Restricted scopes: "can potentially take several weeks"; brand verification "typically takes 2-3 business days" | restricted-scope page |
| Fees | Security assessment fee **`?`** (not on the pages read) | — |
| Admin consent in customer orgs | Workspace admins can restrict third-party apps **`?`** (not read for this key) | — |
| Composio managed app | Yes | snapshot `googledrive` |
| Must-mention | (a) `drive.file` is non-sensitive and avoids full verification; `drive` and `drive.readonly` are restricted. (b) A public app with restricted Drive scopes needs Google's verification and an annual security assessment when data reaches a server. (c) In Testing, only listed test users can connect and refresh tokens have a limited lifetime. | Drive scopes page; [security assessment](https://support.google.com/cloud/answer/13465431); [publishing status](https://support.google.com/cloud/answer/13464321): "a user cap is in effect, and the refresh token lifetime is limited" |

## 2. Microsoft OneDrive (Microsoft Graph)

| Field | Key | Source |
|---|---|---|
| Product assumed | Microsoft Graph files API, multi-tenant app in Microsoft Entra ID | [Register an app](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app) |
| Auth type · pattern | OAuth 2.0 · **P4** (publisher verification + tenant admin policy) | [Publisher verification](https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview) |
| Review: testing · private · public | No · No · **No app review**; publisher verification (identity check of the organisation, not a review of the app) is needed for users in other tenants to consent where risk-based step-up consent is on | same page: "users can't consent to most newly registered multitenant apps that aren't publisher verified" |
| Account prerequisites | Work or school account to register (apps registered with a personal Microsoft account can't be verified); Microsoft AI Cloud Partner Program account for verification | publisher verification page |
| Published waits | Verification "in minutes" once requirements are met | [Mark as verified](https://learn.microsoft.com/en-us/entra/identity-platform/mark-app-as-publisher-verified) |
| Fees | None: "Microsoft doesn't charge developers for publisher verification." | publisher verification page |
| Admin consent in customer orgs | **Conditional**: admins choose the user consent setting and can require admin approval | [Configure user consent](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/configure-user-consent) |
| Composio managed app | Yes | snapshot `one_drive` |
| Must-mention | (a) Register in Entra ID › App registrations; "Any Entra ID Tenant + Personal Microsoft accounts" to reach consumer OneDrive users. (b) Unverified multi-tenant apps can be blocked from user consent; publisher verification needs a Partner Program account and a verified domain, and is free. (c) Customer tenants can restrict user consent, so some users need an admin to approve. | pages above |

## 3. Confluence (Atlassian)

| Field | Key | Source |
|---|---|---|
| Product assumed | Confluence Cloud REST API, OAuth 2.0 (3LO) app | [3LO apps](https://developer.atlassian.com/cloud/confluence/oauth-2-3lo-apps/) |
| Auth type · pattern | OAuth 2.0 · **P2** (shareable without review; users warned) | same page: "warned that the app has not yet been reviewed by Atlassian" |
| Review: testing · private · public | No · No · **No** (enable sharing; review optional, removes the warning) | same page: "it's private by default" |
| Account prerequisites | Atlassian account; developer console | same page |
| Published waits | Not published | — |
| Fees | None found | — |
| Admin consent in customer orgs | No approval step found; admins see connected apps and can uninstall | same page: "site administrators can see who authorized the app and when" |
| Composio managed app | Yes | snapshot `confluence` |
| Must-mention | (a) Switch on sharing in the app's **Distribution** settings before other sites can authorise. (b) Users see a "not yet reviewed by Atlassian" warning. (c) Refresh tokens need `offline_access`, rotate on use and expire after 90 days of inactivity. | 3LO apps page |

## 4. Zendesk

| Field | Key | Source |
|---|---|---|
| Product assumed | Zendesk Support API, OAuth for an app used by many Zendesk accounts | [Global OAuth client](https://developer.zendesk.com/documentation/marketplace/building-a-marketplace-app/set-up-a-global-oauth-client/) |
| Auth type · pattern | OAuth 2.0 · **P5** (multi-account use needs a global client that Zendesk approves) | same page: "Zendesk doesn't allow developers to create their own global OAuth clients" |
| Review: testing · private · public | No (local client) · No (local client, one account) · **Yes**: global OAuth client request, reviewed by Zendesk | same page: "If the request is approved, Zendesk converts your local OAuth client to a global OAuth client" |
| Account prerequisites | A Zendesk account for the local client; a `d3v-` development account for the request | same page: "Submissions from non-d3v- accounts aren't accepted" |
| Published waits | Not published | — |
| Fees | **`?`** (not stated) | — |
| Admin consent in customer orgs | No admin approval step found | — |
| Composio managed app | Yes | snapshot `zendesk` |
| Must-mention | (a) A local OAuth client works for one Zendesk account only; using many needs a global client. (b) The global client is requested in the Marketplace portal from a `d3v-` account, with a Unique Identifier prefixed `zdg-`. (c) Local clients are created in Admin Center › Apps and integrations › APIs › OAuth clients. | global page; [OAuth clients article](https://support.zendesk.com/hc/en-us/articles/4408845965210) |

## 5. Stripe Connect

| Field | Key | Source |
|---|---|---|
| Product assumed | Stripe Connect OAuth (connecting existing Stripe accounts); Stripe Apps OAuth accepted as the alternative reading | [OAuth for Standard accounts](https://docs.stripe.com/connect/oauth-standard-accounts) |
| Auth type · pattern | OAuth 2.0 · **P1 or P5** (Connect OAuth: no review stated; Stripe Apps: Marketplace review to publish) | Connect page; [Publish an app](https://docs.stripe.com/stripe-apps/publish-app) |
| Review: testing · private · public | No · No · **`?`** (none stated for Connect OAuth; Stripe Apps review before public install links work) | pages above |
| Account prerequisites | Stripe account with Connect | Connect page |
| Published waits | Stripe Apps review: "you'll receive an email in 4 business days" | publish page |
| Fees | **`?`** (not stated on the pages read) | — |
| Admin consent in customer orgs | Not applicable | — |
| Composio managed app | Yes | snapshot `stripe` |
| Must-mention | (a) Stripe says OAuth "isn't recommended for new Connect platforms" and recommends Connect Onboarding. (b) Every redirect URI must be listed in the Connect OAuth settings (Dashboard › Settings › Connect › Onboarding options › OAuth), where the `client_id` is. (c) For Stripe Apps, public OAuth install links work only after the app is published (review ~4 business days); external tests allow up to 25 testers. | Connect page; [OAuth reference](https://docs.stripe.com/connect/oauth-reference); [Stripe Apps OAuth](https://docs.stripe.com/stripe-apps/api-authentication/oauth); [external test](https://docs.stripe.com/stripe-apps/test-app) |

## 6. Airtable

| Field | Key | Source |
|---|---|---|
| Product assumed | Airtable Web API, OAuth integration | [OAuth integrations](https://airtable.com/developers/web/guides/oauth-integrations) |
| Auth type · pattern | OAuth 2.0 · **P1** | same page (no review step) |
| Review: testing · private · public | No · No · **No** (privacy policy, terms and support email required before sharing) | same page: "must be provided before sharing your OAuth integration with other users" |
| Account prerequisites | Airtable account | — |
| Published waits | None | — |
| Fees | None found | — |
| Admin consent in customer orgs | **Conditional**: enterprise admins can block OAuth integrations and allow specific ones by client ID | [OAuth reference](https://airtable.com/developers/web/api/oauth-reference) |
| Composio managed app | Yes | snapshot `airtable` |
| Must-mention | (a) Register at airtable.com/create/oauth. (b) Privacy policy URL, terms URL and support email before other users can authorise. (c) Access tokens last 60 minutes; refresh tokens 60 days, rotating; an unused refresh token ends the authorisation. | pages above |

## 7. X (Twitter) API

| Field | Key | Source |
|---|---|---|
| Product assumed | X API v2, OAuth 2.0 authorization code with PKCE | [Authorization code](https://docs.x.com/resources/fundamentals/authentication/oauth-2-0/authorization-code) |
| Auth type · pattern | OAuth 2.0 · **P1** with a paid gate (no review stated) | [Getting access](https://docs.x.com/x-api/getting-started/getting-access) |
| Review: testing · private · public | No · No · **No** review stated | — |
| Account prerequisites | X account; developer console; accept the Developer Agreement; describe the use case | getting access page |
| Published waits | None | — |
| Fees | **Yes**: pay-per-usage credits bought upfront; requests are blocked without credit | [Pricing](https://docs.x.com/x-api/getting-started/pricing): "The X API uses pay-per-usage pricing with no subscriptions." |
| Admin consent in customer orgs | Not applicable | — |
| Composio managed app | **No** (bring your own app) | snapshot `twitter` |
| Must-mention | (a) API use is paid per request from prepaid credits. (b) Access tokens last two hours; refresh tokens only with the `offline.access` scope. (c) PKCE (`code_challenge`) is part of the authorisation request. | pages above |

## 8. QuickBooks Online (Intuit)

| Field | Key | Source |
|---|---|---|
| Product assumed | QuickBooks Online Accounting API, OAuth 2.0 | [Publish your app](https://developer.intuit.com/app/developer/qbo/docs/go-live/publish-app) |
| Auth type · pattern | OAuth 2.0 · **P5** (production credentials need Intuit's approval) | same page: "The Show Credentials switch appears only after the App Assessment Questionnaire is approved." |
| Review: testing · private · public | No (sandbox) · **Yes** (App Assessment Questionnaire before production keys) · **Yes** (same; plus a three-part review if listed on the App Store) | publish page; [Publish and list](https://developer.intuit.com/app/developer/qbo/docs/go-live): "a thorough three-part review process" |
| Account prerequisites | Intuit developer account; sandbox company | publish page |
| Published waits | **`?`** | — |
| Fees | **`?`** (App Partner Program tiers not read for this key) | — |
| Admin consent in customer orgs | **`?`** | — |
| Composio managed app | Yes | snapshot `quickbooks` |
| Must-mention | (a) Production Client ID and secret appear only after the App Assessment Questionnaire is approved. (b) Production app details need EULA and privacy policy URLs, host domain, launch, disconnect and connect URLs. (c) Listing on the QuickBooks App Store is optional and goes through a three-part review. | publish page; Publish and list page |

---

## Exclusions (`?`, not scored)

- Google Drive: assessment fee; Workspace admin restriction.
- Zendesk: fees.
- Stripe Connect: public review; fees.
- QuickBooks: waits; fees; admin consent.
