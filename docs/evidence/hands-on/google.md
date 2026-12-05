# Hands-on: Google Cloud console (Gmail OAuth client)

Status: complete · Tested 2026-12-05 · IDs GC1–GC11

**Setup.**
- Account: a personal Google account with no organisation and no billing.
- Project `oauth-guide-test` with one OAuth client (Web application).
- Redirect URI registered: Composio's v3 callback, `https://backend.composio.dev/api/v3/toolkits/auth/callback`.
- Driven by an agent in the browser. A person accepted the terms and chose the account.

**Never done:** submitting for verification, enabling billing, allowing any scope, or recording the client secret (its dialog was dismissed unseen). The project was shut down the same day.

## Timeline

| Step | Owner | Time | Note |
|---|---|---|---|
| Accept Google Cloud terms and country | Person | — | Blocking dialog on first use |
| Create project | Agent | ~1 min | "No organization" |
| App information (name, support email), audience Internal/External, developer contact | Agent | ~2 min | [GC1](#gc1) |
| Agree to the Google API Services User Data Policy | Person | — | Required to finish |
| Create OAuth client (web) | Agent | ~2 min | [GC2](#gc2); "may take 5 minutes to a few hours" to take effect |
| Branding check | Agent | ~1 min | [GC3](#gc3) |
| Add scopes | Agent | ~3 min | Only scopes of enabled APIs are listed; [GC4](#gc4) |
| Verification Center, Audience | Agent | ~1 min | [GC5](#gc5), [GC6](#gc6), [GC7](#gc7) |

**Total agent time ≈ 12–15 minutes**, plus two steps only a person can do (terms, data policy).

## Findings

Screenshots are cropped; account names, emails, avatars and IDs are covered.

<a id="gc1"></a>**GC1 · The review requirement is not visible at creation.** Choosing the External audience says only that you "may need to verify your app". Nothing at this point says which scopes or audiences trigger review.

![GC1: The review requirement is not visible at creation](../screenshots/gc1.png)

<a id="gc2"></a>**GC2 · An "AI-powered agent" client option exists.** The OAuth client form has a "Use this client for an AI-powered agent" checkbox, aimed at clients using Google's MCP tools. Google advises separate clients for agent and standard features. Its effect on review was not tested.

![GC2: An "AI-powered agent" client option exists](../screenshots/gc2.png)

<a id="gc3"></a>**GC3 · Registering Composio's callback adds `composio.dev` as an authorized domain.** Brand verification requires proving ownership of the authorized domains in Search Console, which a Composio customer cannot do for `composio.dev`. Composio documents an optional callback forwarder on your own domain (white-labelling page, [S5](../sources.md)); support for Google is not stated there. Inferred, not tested: with a forwarder, the authorized domain becomes yours and can be verified.

![GC3: Registering Composio's callback adds `composio.dev` as an authorized domain](../screenshots/gc3.png)

<a id="gc4"></a>**GC4 · Scope choice sets the tier.** In the same app, `drive.file`, `email`, `profile` and `openid` showed as non-sensitive, `gmail.send` as sensitive, and `gmail.readonly` as restricted ("Gmail scopes").

![GC4: Scope choice sets the tier](../screenshots/gc4.png)

<a id="gc5"></a>**GC5 · "Verification is not required" while Testing**, even with a restricted scope configured. The Verification Center gives no warning of what publishing will require.

![GC5: "Verification is not required" while Testing](../screenshots/gc5.png)

<a id="gc6"></a>**GC6 · Publish is disabled until Branding is complete**: home page, privacy policy and authorized domains.

![GC6: Publish is disabled until Branding is complete](../screenshots/gc6.png)

<a id="gc7"></a>**GC7 · Personal accounts have no Internal path, and testers are capped.** "Make internal" is disabled without an organisation. Test users count toward a 100-user cap for the app's lifetime.

![GC7: Personal accounts have no Internal path, and testers are capped](../screenshots/gc7.png)

<a id="gc8"></a>**GC8 · The account chooser names `composio.dev`, not your app.** With Composio's callback and an unverified brand, users see "Choose an account to continue to composio.dev".

![GC8: The account chooser names `composio.dev`, not your app](../screenshots/gc8.png)

<a id="gc9"></a>**GC9 · Non-test users are blocked with a 403.** "Access blocked: composio.dev has not completed the Google verification process … can only be accessed by developer-approved testers", with `Error 403: access_denied`.

![GC9: Non-test users are blocked with a 403](../screenshots/gc9.png)

<a id="gc10"></a>**GC10 · Adding a test user is fiddly.** The email must be turned into a chip (press Enter) before Save works. A repeat save showed "Ineligible accounts not added" while the table listed the account.

![GC10: Adding a test user is fiddly](../screenshots/gc10.png)

<a id="gc11"></a>**GC11 · Even invited testers see a warning.** "Google hasn't verified this app — You've been given access to an app that's currently being tested. You should only continue if you know the developer that invited you." The default button is "Back to safety". Brief pilot users before they connect.

![GC11: Even invited testers see a warning](../screenshots/gc11.png)

## Not tested

What happens after consent (tokens, the 7-day expiry, Composio's handling of the code); publishing and the verification submission; logo upload (Branding says it triggers verification outside Testing or Internal).
