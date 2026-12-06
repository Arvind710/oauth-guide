# Answer key: held-out live evaluation

> **Status:** Frozen before the first held-out run (eval.md E2) · **Written:** 2026-12-06 from official provider pages only · **Composio snapshot:** `data/composio-managed.json`, fetched 2026-12-05
>
> One section per held-out app. Every field carries its source; quotes are short extracts from the provider's own page, read on 2026-12-06. A field marked **`?`** is uncertain in the key itself and is **excluded from scoring**. Exclusions are listed at the end and are repeated in the report.

**Defaults for every app** (eval.md §4.1): public audience, typical agent use, empty "Tailor it". "Review per stage" reads: testing (developer and listed testers) · private (own organisation) · public (any customer).

**Grading notes fixed in advance**
- LE-1 accepts either pattern where a cell lists two ("P1 or P5"), as eval.md §4.4 allows for audience-dependent providers.
- LE-7 counts a "yes" only if the guide names the review given here (or an obvious synonym, e.g. "Marketplace review").
- LE-9 counts a must-mention fact if its meaning is present under any tag.

---

## 1. Jira (Atlassian)

| Field | Key | Source |
|---|---|---|
| Product assumed | Jira Cloud platform REST API, OAuth 2.0 (3LO) app | [3LO apps](https://developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/) |
| Auth type · pattern | OAuth 2.0 · **P2** (shareable by link without review; users are warned the app is unreviewed) | same page: "warned that the app has not yet been reviewed by Atlassian" |
| Review: testing · private · public | No · No · **No** (enable sharing; no Atlassian review; Marketplace listing optional) | same page: "it's private by default"; "Enabling sharing doesn't make your app available on the Atlassian Marketplace" |
| Account prerequisites | Atlassian account; developer console | same page |
| Published waits | None for 3LO sharing (not published) | — |
| Fees | None found | — |
| Admin consent in customer orgs | No install approval found; admins can uninstall or block app data access | same page: "An admin can only choose to uninstall the app"; [block app access](https://support.atlassian.com/security-and-access-policies/docs/block-app-access/) |
| Composio managed app | Yes | snapshot `jira` |
| Must-mention | (a) Sharing must be switched on in the app's **Distribution** settings before other sites can install. (b) Users see a "not yet reviewed by Atlassian" warning. (c) Refresh tokens need the `offline_access` scope, rotate on every use and expire after 90 days of inactivity. | 3LO apps page (all three) |

## 2. Slack

| Field | Key | Source |
|---|---|---|
| Product assumed | Slack Web API, OAuth 2.0 app (bot/user tokens) | [Distribution](https://docs.slack.dev/distribution/) |
| Auth type · pattern | OAuth 2.0 · **P1 or P5**: unlisted public distribution is self-serve, but commercial distribution is directed to the Marketplace (and unlisted apps get reduced rate limits) | same page: "Activate Public Distribution"; [rate-limit changelog](https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps): "the only appropriate channel for commercially distributing apps" |
| Review: testing · private · public | No · No · **`?`** (unlisted needs none; Marketplace review needed for full rate limits and commercial distribution) | as above |
| Account prerequisites | A Slack workspace to develop in | [App settings quickstart](https://docs.slack.dev/app-management/quickstart-app-settings) |
| Published waits | Marketplace: preliminary review up to 10 business days; functional review up to 10 weeks for new submissions | [Marketplace review guide](https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide) |
| Fees | None for Marketplace inclusion | rate-limit changelog: "Slack does not charge for Marketplace inclusion" |
| Admin consent in customer orgs | **Conditional**: admins can turn on "Require approved apps" | [Manage app approval](https://slack.com/help/articles/222386767-Manage-app-approval-for-your-workspace) |
| Composio managed app | Yes | snapshot `slack` |
| Must-mention | (a) Non-Marketplace apps created after 29 May 2025 are limited to 1 request per minute (15 objects) on `conversations.history` / `conversations.replies`. (b) Marketplace submission needs 10 or more active workspaces. (c) Workspaces can require admin approval before install. | changelog; review guide: "installed on 10 or more active workspaces"; app-approval article |

## 3. HubSpot

| Field | Key | Source |
|---|---|---|
| Product assumed | HubSpot CRM APIs, public (Marketplace) OAuth app on the developer platform | [Manage apps](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/manage-apps-in-hubspot) |
| Auth type · pattern | OAuth 2.0 · **P5** (more than 25 installs needs a Marketplace listing, which is reviewed) | same page: "can be installed in up to 25 accounts" |
| Review: testing · private · public | No · No · **Yes: App Marketplace listing review** (HubSpot Ecosystem Quality team) | [Listing requirements](https://developers.hubspot.com/docs/apps/developer-platform/list-apps/listing-your-app/app-marketplace-listing-requirements): "manually reviewed by the HubSpot Ecosystem Quality team" |
| Account prerequisites | HubSpot account with developer tools (legacy developer accounts were migrated); developer test accounts for testing | [Account types](https://developers.hubspot.com/docs/getting-started/account-types) |
| Published waits | Initial review within 10 business days; full feedback process up to 60 days | listing requirements page |
| Fees | None to list or certify; no revenue share | [Certification requirements](https://developers.hubspot.com/docs/apps/developer-platform/list-apps/apply-for-certification/certification-requirements) |
| Admin consent in customer orgs | **Yes**: installer must be a Super Admin or hold Marketplace access plus the scopes' permissions | [OAuth quickstart](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/oauth/oauth-quickstart-guide): "You must be a Super Admin to install an app" |
| Composio managed app | Yes | snapshot `hubspot` |
| Must-mention | (a) Before listing, the app installs in at most 25 accounts (test accounts excluded). (b) Listing needs at least three active installs. (c) Users see an "unverified" banner until the domain is verified. | manage-apps page; listing requirements; [legacy public apps](https://developers.hubspot.com/docs/apps/legacy-apps/public-apps/overview) |

## 4. Salesforce

| Field | Key | Source |
|---|---|---|
| Product assumed | Salesforce Platform REST API via an **external client app** (connected-app creation restricted since Spring '26) | [Create a Connected App](https://help.salesforce.com/s/articleView?id=xcloud.connected_app_create.htm&type=5): "Connected apps creation is restricted as of Spring '26" |
| Auth type · pattern | OAuth 2.0 · **P4** (works technically, but each customer org's admin must install the app before new users can authorise it) | [Usage restrictions change](https://help.salesforce.com/s/articleView?id=005132365&type=1): "block end users from using uninstalled connected apps" |
| Review: testing · private · public | No · No · **`?`** (security review is required to distribute on AgentExchange; not established for unlisted package installs) | [Security review](https://developer.salesforce.com/docs/platform/isvforce/guide/security-review-guidelines.html): "To distribute … on AgentExchange, they must pass our security review" |
| Account prerequisites | A Salesforce org (e.g. Developer Edition); external client apps are packaged for distribution | [External Client Apps](https://help.salesforce.com/s/articleView?id=xcloud.external_client_apps.htm&type=5) |
| Published waits | Not published in the pages read | — |
| Fees | `?` (security review fee not read) | — |
| Admin consent in customer orgs | **Yes**: uninstalled apps are blocked for new users unless they hold "Approve Uninstalled Connected Apps" (since September 2025) | usage-restrictions article |
| Composio managed app | Yes | snapshot `salesforce` |
| Must-mention | (a) Since September 2025, users can't authorise an app their org hasn't installed (admin must install it, or grant "Approve Uninstalled Connected Apps"). (b) New connected apps can't be created since Spring '26: use an external client app. (c) Subscriber-org admins set the app's policies; the developer can't. | usage-restrictions article; create page; External Client Apps: "Subscriber org admins manage app policies" |

## 5. Xero

| Field | Key | Source |
|---|---|---|
| Product assumed | Xero Accounting API, multi-organisation OAuth 2.0 app | [Pricing](https://developer.xero.com/pricing) |
| Auth type · pattern | OAuth 2.0 · **P5** (connection tiers: free tier capped; higher tiers paid and certification-gated) | [Pricing FAQ](https://developer.xero.com/faq/pricing-and-policy-updates): "apply for Plus (your app will need to pass certification)" |
| Review: testing · private · public | No · No · **Yes: Xero app certification** (needed beyond the Core tier; Core itself needs payment, not certification) | pricing page; [Commercial terms](https://developer.xero.com/xero-developer-platform-commercial-terms) |
| Account prerequisites | Free Xero account; Demo Company for testing | [FAQ](https://developer.xero.com/faq): "sign up for a free Xero account" |
| Published waits | Not published for certification | — |
| Fees | Starter: 5 connections, no charge; Core: 50 connections, AUD 35/month; Plus: 1,000, AUD 245/month; Advanced: 10,000, AUD 1,445/month; Enterprise on application | pricing page |
| Admin consent in customer orgs | Conditional: the connecting user needs Standard, Adviser or Administrator access with the Connected Apps permission | FAQ |
| Composio managed app | **No** (BYO app required) | snapshot `xero` |
| Must-mention | (a) The free Starter tier allows 5 connected organisations; more needs a paid tier. (b) Plus and above (over 50 connections) need certification. (c) Access tokens last 30 minutes; unused refresh tokens expire after 60 days. | pricing page; pricing FAQ; FAQ |

## 6. Zoom

| Field | Key | Source |
|---|---|---|
| Product assumed | Zoom API, General app with user-managed OAuth | [Create an app](https://developers.zoom.us/docs/integrations/create/) |
| Auth type · pattern | OAuth 2.0 · **P5** (users outside the developer's account need Zoom's approval: a time-boxed beta share or a reviewed Marketplace app) | [Distribute](https://developers.zoom.us/docs/distribute/) |
| Review: testing · private · public | No · No · **Yes: App Submission Review** (Marketplace operations review + security audit; also for unlisted apps) | Distribute page; [App review process](https://developers.zoom.us/docs/distribute/app-review-process/): "Public and unlisted apps undergo a dedicated review process" |
| Account prerequisites | Zoom account; owner, admin or the "Zoom for developers" role | create page |
| Published waits | Review: not published ("varies based on app quality"); beta-share request: response within 3–4 business days | review-process page; [Sharing private and beta apps](https://developers.zoom.us/docs/distribute/sharing-private-and-beta-apps/) |
| Fees | None found | — |
| Admin consent in customer orgs | `?` (admin pre-approval setting not confirmed) | — |
| Composio managed app | Yes | snapshot `zoom` |
| Must-mention | (a) Sharing an unpublished app outside your account needs Zoom's approval and is time-limited (4 weeks, renewable). (b) Review includes a security audit; Zoom may ask to remove unneeded scopes. (c) Private apps are limited to members of the developer's own Zoom account. | sharing page: "You must get approval from Zoom to share"; review-process page; sharing page |

## 7. Dropbox

| Field | Key | Source |
|---|---|---|
| Product assumed | Dropbox API v2, scoped-access app | [Developer guide](https://docs.dropboxapi.com/dropbox-api/docs/developer-resources/developer-guide) |
| Auth type · pattern | OAuth 2.0 · **P5** (development status is capped; production status needs approval) | same page |
| Review: testing · private · public | No · No · **Yes: production status approval** | same page: "apply for and receive production status approval" |
| Account prerequisites | Dropbox account; App Console | [Quick start](https://docs.dropboxapi.com/dropbox-api/docs/get-started/quick-start.md) |
| Published waits | Not published; review only starts after 50 linked users | developer guide |
| Fees | None found | — |
| Admin consent in customer orgs | Conditional: team admins can block apps | [App integrations (help)](https://help.dropbox.com/integrations/app-integrations) |
| Composio managed app | Yes | snapshot `dropbox` |
| Must-mention | (a) Development status: up to 500 users; at 50 linked users the developer has two weeks to get production approval, or linking freezes. (b) Production review starts only after 50 users. (c) Refresh tokens need `token_access_type=offline`. | developer guide: "linked with up to 500 total Dropbox users", "you will have two weeks"; [OAuth guide](https://docs.dropboxapi.com/dropbox-api/docs/oauth) |

## 8. Linear

| Field | Key | Source |
|---|---|---|
| Product assumed | Linear GraphQL API, OAuth 2.0 application | [OAuth 2.0](https://linear.app/developers/oauth-2-0-authentication) |
| Auth type · pattern | OAuth 2.0 · **P1** (no review to authorise; directory listing optional) | [Integration directory](https://linear.app/developers/integration-directory): "You can also build your own integrations and submit them" |
| Review: testing · private · public | No · No · **No** | as above |
| Account prerequisites | A Linear workspace (a dedicated one recommended) | OAuth page |
| Published waits | None | — |
| Fees | None found | — |
| Admin consent in customer orgs | **Conditional**: paid workspaces can turn on third-party application approvals | [Third-party app approvals](https://linear.app/docs/third-party-application-approvals) |
| Composio managed app | Yes | snapshot `linear` |
| Must-mention | (a) Workspace admins can require approval for third-party apps. (b) Access tokens last 24 hours and refresh tokens 30 days (all apps since 1 April 2026). (c) Directory listing is optional and curated. | approvals page; OAuth page: "The access token is valid for 24 hours"; directory page |

---

## Exclusions (fields marked `?`)

| App | Field | Why |
|---|---|---|
| Slack | Review at public stage (LE-7) | Unlisted public distribution needs no review, but Slack directs commercial distribution to the reviewed Marketplace; both readings are defensible. 23 stage verdicts scored instead of 24. |
| Salesforce | Review at public stage (LE-7) | Security review is required to list on AgentExchange; the pages read don't settle whether an unlisted package install needs it. 22 stage verdicts scored. |
| Salesforce | Fees | Security review fee page not read. |
| Zoom | Admin consent | No official admin pre-approval page was read. |

**Scored totals:** LE-1 8 apps · LE-7 22 stage verdicts (threshold scaled: ≥ 20 / 22) · LE-9 24 must-mention facts.
