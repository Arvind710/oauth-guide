# Hands-on: Shopify app with the authorization code grant, end to end (timeline guide)

Status: complete · Tested 2026-12-06 · IDs LSH1–LSH14

**Setup.**
- Account: a Shopify login with no Partner organization.
- Partner organization "oauth-path test"; dev store "oauth-path test store" (`oauth-path-test-store.myshopify.com`, Basic test plan).
- App "oauth-guide store test": not embedded, allowed redirection URL `http://localhost:8787/oauth/callback`, scope `read_products`, no distribution method chosen.
- An agent (Claude in Chrome) drove the Dev Dashboard and the store admin. A person signed in, chose the account, entered the business address and phone number, accepted the Partner Program Agreement, copied the client secret into a local `.env` file the agent never opened, and clicked Install.
- The code under test is what the timeline guide generates (`lib/lab/templates.ts`), run unchanged apart from the header added after [LSH10](#lsh10); the agent supplied the environment variables.

**Never done:** choosing a distribution method, registering for the App Store, submitting for review, requesting protected customer data, or revealing the client secret on screen. Screenshots are cropped; the account email and name are blurred. The app was uninstalled and deleted the same day.

## Timeline

Times are wall-clock from the session log, including round trips.

| Step | Owner | Time | Note |
|---|---|---|---|
| Sign in; Dev Dashboard says 401 | Person | <1 min | [LSH1](#lsh1) |
| Create a Partner organization | Person + agent | ~5 min | [LSH2](#lsh2) |
| Create a dev store | Agent | ~1.5 min | [LSH3](#lsh3) |
| Create the app, release its first version | Agent | ~2 min, including a rename | [LSH4](#lsh4), [LSH5](#lsh5) |
| Copy the client ID and secret | Agent (ID) + person (secret) | ~2 min | [LSH6](#lsh6) |
| Install on the dev store; tokens, refresh, first call (TypeScript) | Person + code | ~3.5 min, including finding the tab | [LSH7](#lsh7), [LSH8](#lsh8) |
| Second run (Python): install screen skipped | Code | 11 s | [LSH8](#lsh8) |
| No `expiring=1`; token errors; unregistered redirect; forged callback | Agent | ~2 min | [LSH9](#lsh9)–[LSH12](#lsh12) |
| Uninstall, cancelled install, delete the app | Agent | ~3 min | [LSH13](#lsh13), [LSH14](#lsh14) |

From signing in to a working call took about 15 minutes, a third of it the Partner sign-up.

## Findings

<a id="lsh1"></a>**LSH1 · A Shopify login alone can't open the Dev Dashboard.** dev.shopify.com showed "401: Unauthorized": the account "isn't linked to any Shopify stores or organizations with access to the Dev Dashboard", with a link to "Create a new Partner organization". The link opened an account picker on accounts.shopify.com.

![LSH1: the Dev Dashboard's 401 page](../screenshots/lsh-401.png)

<a id="lsh2"></a>**LSH2 · The Partner organization asks for a business address, phone and an agreement.** Three screens: main focus (Build apps, among five), business location (country and state), then business contact information: Business name ("how your business will appear to Shopify merchants"), Job title, Address, City, Zip/postal code, Phone number, Business email, optional LinkedIn and Facebook, a WhatsApp opt-in, and "I have read and agree to the Partner Program Agreement". **Create partner organization** went straight to the Dev Dashboard: no email check, no fee.

![LSH2: the Partner organization contact form (email blurred)](../screenshots/lsh-partner-form.png)

<a id="lsh3"></a>**LSH3 · A dev store takes seconds.** Home › Create a store opened a new tab: **Dev** ("Testing, dev, or staging environments") or Client transfer, a store name, a Shopify plan (Basic, Grow, Advanced or Plus, "Test plan features for free"), and optional test data. **Create store** opened the store admin about 10 seconds later. The store's domain came from its name: `oauth-path-test-store.myshopify.com`.

<a id="lsh4"></a>**LSH4 · The app form, and a name rule.** Apps › Create app is one page: App name, Version name, App URL (pre-filled `https://example.com`), **Embed app in Shopify admin** (ticked by default), Allowed redirection URL(s) as a comma-separated list, **Use legacy install flow** (unticked), Scopes as a comma-separated list, and the Webhooks API version (2026-10). `http://localhost:8787/oauth/callback` was accepted. The first name was refused: "App name can't contain "Shopify"".

![LSH4: the app form with Embed unticked, a localhost redirect URL and read_products](../screenshots/lsh-app-form.png)

![LSH4: Shopify refuses an app name containing "Shopify"](../screenshots/lsh-name-error.png)

<a id="lsh5"></a>**LSH5 · Creating the app releases a version.** Create app opened a "Release version" dialog; after **Release**, the Versions page listed `oauth-path-store-test-1` as Active. URLs and scopes live on the version. No terms, no review.

![LSH2–LSH5: dev store and app (recording; name blurred)](../screenshots/lsh-create.gif)

<a id="lsh6"></a>**LSH6 · Credentials are on the app's Overview.** The Overview has cards for Installs ("Test app"), Credentials (Client ID; Client secret masked, each with a copy button), Distribution ("Select distribution method") and Versions. The copy button copies the secret while it stays masked.

<a id="lsh7"></a>**LSH7 · The merchant's Install screen.** Opening the generated authorize URL went to the store admin: "Install app", the app's name and the Partner organization's name, "This app needs access to:" **View staff and contributor data · Store owner** (not requested) and **View store data · Products** (`read_products`), with **Cancel** and **Install**. No distribution method was needed to install on the organization's own dev store.

![LSH7: Shopify's Install app screen](../screenshots/lsh-install.png)

<a id="lsh8"></a>**LSH8 · The generated code works end to end with `expiring=1`.** The TypeScript file printed "Code exchanged. Scopes granted: read_products", "Refresh token received: true", "New access token expires in 3599 s", and "Shopify GraphQL shop { name }: 200 { name: 'oauth-path test store', … }". The callback carried `code`, `hmac`, `host`, `shop`, `state` and `timestamp`; the HMAC over the sorted parameters (including `host`, which the docs' example omits) matched. Shopify accepted the extra `grant_type` and `redirect_uri` fields in the code exchange. The Python file then ran the same way; this time Shopify skipped the Install screen and redirected straight back.

<a id="lsh9"></a>**LSH9 · Without `expiring=1`, the token works for nothing.** The same exchange without `expiring` returned a token with no refresh token, and the first API call got HTTP 403: "Non-expiring access tokens are no longer accepted for the Admin API."

<a id="lsh10"></a>**LSH10 · Token errors come as HTML unless you ask for JSON.** With the real client ID and secret:
- a made-up code: HTTP 400, "The authorization code was not found or was already used" (`invalid_request`);
- a wrong secret: HTTP 400, "Missing or invalid client secret" (`invalid_request`);
- a made-up refresh token: HTTP 401, "This request requires an active refresh_token" (`invalid_grant`).

Each came back as an HTML page ("Oauth error invalid_request"). With `Accept: application/json` the same request returned `{"error":"invalid_request","error_description":"The authorization code was not found or was already used"}`. The generated code now sends that header.

<a id="lsh11"></a>**LSH11 · An unregistered redirect URI.** Authorizing with `http://localhost:9999/wrong` showed "Oops, something went wrong." and "Oauth error invalid_request: The redirect_uri is not whitelisted".

![LSH11: Shopify's page for an unregistered redirect URI](../screenshots/lsh-redirect-error.png)

<a id="lsh12"></a>**LSH12 · A forged callback is rejected.** A request to the callback with the right state but a made-up `hmac` got "hmac mismatch: ignore this callback" from the generated code.

<a id="lsh13"></a>**LSH13 · Cancel never reaches the app.** After uninstalling, a new authorization showed the Install screen again. **Cancel** kept the merchant in the admin ("Installation canceled… was not added to your shop and can't access your data"); nothing was sent to the redirect URI, and the code kept waiting.

<a id="lsh14"></a>**LSH14 · Uninstalling and deleting.** Settings › Apps › ••• › Uninstall asks for a reason ("Select all that apply") before the button works, and warns that the app's data "is deleted". In the Dev Dashboard, Settings › Delete app says the app "will be permanently deleted from Shopify. This can't be undone."

## Corrections

| Source | Said | Observed |
|---|---|---|
| Library claim `v-wait-testing` / `v-cost1-testing` (tagged unknown) | No wait or cost stated for apps and dev stores | Free, about 10 seconds for a store, no review ([LSH3](#lsh3), [LSH5](#lsh5)) |
| Library claim `s-see-public` (tagged unknown) | The grant screen's wording isn't known | "Install app", "This app needs access to:", Cancel and Install ([LSH7](#lsh7)) |
| Library claim `s-app-url` | The callback carries code, hmac, shop, state and timestamp | Also `host`, which the HMAC covers ([LSH8](#lsh8)) |
| Library claim `s-see-testing` | The merchant approves or denies | Denying (Cancel) sends nothing to the app ([LSH13](#lsh13)) |

## Not tested

Custom and public distribution, the install link, App Store registration and review, protected customer data, embedded apps, the legacy install flow, Plus organizations, and the curl variant. The code with `Accept: application/json` was checked with curl after the app's last full run, not in another full run.
