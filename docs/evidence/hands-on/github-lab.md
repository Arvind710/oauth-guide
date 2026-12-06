# Hands-on: GitHub OAuth app, end to end (timeline guide)

Status: complete · Tested 2026-12-06 · IDs LGH1–LGH11

**Setup.**
- Account: a personal GitHub account with no OAuth apps.
- App "oauth-path GitHub test", homepage `https://oauth-path-guides.vercel.app`, redirect URI `http://localhost:8787/oauth/callback`. Scope: `read:user`.
- An agent (Claude in Chrome) drove github.com. A person generated the client secret and saved it to a local `.env` file that the agent never opened, and clicked Authorize.
- The code under test is what the timeline guide generates (`lib/lab/templates.ts`). It ran unchanged; the agent supplied the environment variables with `node --env-file`.

**Never done:** listing on Marketplace or transferring the app. Screenshots are cropped to remove the account; the account name, avatar and client ID are blurred where they remained. The app was deleted the same day; deleting it invalidates its tokens.

**Earlier test.** The library guide's GitHub test (GH1–GH5 in [github.md](github.md)) registered an app and stopped at the authorize screen. This run completes the flow with the guide's own code.

## Timeline

Times are wall-clock with an agent driving, from the session log, including round trips.

| Step | Owner | Time | Note |
|---|---|---|---|
| Developer settings → New OAuth app → fill in → Register | Agent | 50 s | [LGH1](#lgh1)–[LGH3](#lgh3) |
| Generate the client secret, save it to `.env` | Person | ~5 min | [LGH4](#lgh4) |
| Consent, tokens, refresh, `GET /user` (TypeScript) | Person + code | <1 min | [LGH5](#lgh5), [LGH6](#lgh6) |
| Second run (Python): consent skipped | Code | 35 s | [LGH7](#lgh7), [LGH8](#lgh8) |
| Unregistered redirect URI | Agent | <1 min | [LGH9](#lgh9) |
| Wrong code and refresh token at the token endpoint | Agent | <1 min | [LGH10](#lgh10) |

From an empty Developer settings page to a working connection took about 7 minutes, almost all of it the person's secret handling.

## Findings

<a id="lgh1"></a>**LGH1 · The button and form names differ from GitHub's docs.** With no apps, the Developer settings page shows "No OAuth apps" and a **New OAuth app** button (the docs say "Register a new application"). The form is titled "Register a new OAuth app".

<a id="lgh2"></a>**LGH2 · Redirect URIs are a list, with optional wildcard matching.** Instead of one "Authorization callback URL" field, the form has a **Redirect URIs** section: "You may add up to 10 redirect URIs", each with its own **Allow wildcard matching** box (off by default). The form warns that wildcard matching "allows tokens to be sent to all subdomains and additional paths", so only enable it if you control every match.

![LGH2: Redirect URIs list with wildcard matching, Device Flow and token expiry on the registration form](../screenshots/lgh-form.png)

<a id="lgh3"></a>**LGH3 · Token expiry is set on the form, then moves to Optional features.** "Expire user access tokens" is on the registration form, ticked by default: "This will provide a `refresh_token`…". After registering, it is no longer on the settings page; it appears under **Optional features › Token expiration** ("Access tokens will expire after 8 hours…") with an **Opt-out** button. Registration needed no review and showed no terms.

![LGH3: Optional features page with Token expiration and Opt-out](../screenshots/lgh-token-expiry.png)

![LGH1–LGH3: registering the app (recording)](../screenshots/lgh-register.gif)

<a id="lgh4"></a>**LGH4 · The secret is shown once, in full, on the app page.** "Generate a new client secret" shows the full secret on the General page until it is reloaded; afterwards only its last characters show. The person saved it from the clipboard straight into `.env`. An agent driving the browser should stop before generating the secret and not read the page until it has been reloaded.

<a id="lgh5"></a>**LGH5 · The authorize screen.** "Authorize oauth-path GitHub test", "by {owner}", "wants to access your {account} account", "Personal user data: Profile information (read-only)", "Authorizing will redirect to http://localhost:8787", and the trust badges "Not owned or operated by GitHub", "Created less than a day ago", "Fewer than 10 GitHub users". The Authorize button is briefly disabled after the page loads.

![LGH5: GitHub's authorize screen for a new app (account blurred)](../screenshots/lgh-consent.png)

<a id="lgh6"></a>**LGH6 · The generated code works end to end, with PKCE and the client secret together.** The TypeScript file, run unchanged, printed:
1. "Code exchanged. Scopes granted: read:user"; refresh token received.
2. "Refreshed. New access token expires in 28800 s" (8 hours).
3. "GitHub GET /user: 200", with the login and ID.

The callback also carries `iss=https://github.com/login/oauth` (the issuer, RFC 9207); the code ignores it.

<a id="lgh7"></a>**LGH7 · A second authorization skips the consent screen.** Opening a new authorize URL for the same app and scope redirected straight back to the callback, with no screen. The Python file, run unchanged, then printed the same three results.

<a id="lgh8"></a>**LGH8 · The TypeScript server kept running after its callback.** It calls `server.close()`, which waits for open keep-alive connections, and the browser kept one open. The process stayed up for about a minute and answered the next run's callback (over `[::1]:8787`, while Python listened on `127.0.0.1:8787`) with "state mismatch". The generated code now closes all connections after the callback, so the process exits at once.

<a id="lgh9"></a>**LGH9 · An unregistered redirect URI shows a warning page, not an error code.** Authorizing with `http://localhost:9999/wrong` showed "Be careful! The `redirect_uri` is not associated with this application. The application might be misconfigured or could be trying to redirect you to a website you weren't expecting." The browser never shows `redirect_uri_mismatch`.

![LGH9: GitHub's page for an unregistered redirect URI](../screenshots/lgh-redirect-error.png)

<a id="lgh10"></a>**LGH10 · Token errors come back with HTTP 200.** With the real client ID and secret:
- a made-up code returned HTTP 200 with `{"error":"bad_verification_code","error_description":"The code passed is incorrect or expired."…}`;
- a made-up refresh token returned HTTP 200 with `{"error":"bad_refresh_token","error_description":"The refresh token passed is incorrect or expired."…}`;
- without `Accept: application/json`, the same error came back form-encoded (`error=bad_verification_code&…`).

Code must check the body for `error`, not the status. The generated code does.

<a id="lgh11"></a>**LGH11 · Where users disconnect.** A user's authorized apps are under Settings › Applications › **Authorized OAuth Apps** (`https://github.com/settings/applications`), with a "…" menu per app and "Revoke all". Deleting the app from Developer settings › Advanced › Danger zone warns that it "will invalidate any access tokens authorized by users", then queues the deletion ("It may take a few minutes to complete"). No screenshot: the page lists the account's other apps.

## Corrections to the library guide

The timeline guide drops three library claims this run contradicted and uses tested claims instead. The library guide (now the earlier version) is unchanged.

| Library claim | Said | Observed |
|---|---|---|
| `s-register-path` | The button reads "Register a new application" if you have no apps yet | "New OAuth app" ([LGH1](#lgh1)) |
| `s-register-fields` | The callback field is "Authorization callback URL" | A "Redirect URIs" list, each with "Allow wildcard matching" ([LGH2](#lgh2)) |
| `s-callback-max` | Add more with "Add callback URL" | "Add redirect URI" ([LGH2](#lgh2)) |

The library's `redirect_uri_mismatch` claims stay true for the API, but users see the page in [LGH9](#lgh9), so the guide's pitfall quotes that page.

## Not tested

The organisation approval flow (no organisation with OAuth app access restrictions was available), Marketplace listing, Device Flow, GitHub Apps, and the curl variant.
