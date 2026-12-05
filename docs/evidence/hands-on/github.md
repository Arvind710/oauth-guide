# Hands-on: GitHub OAuth app

Status: complete · Tested 2026-12-05 · IDs GH1–GH5

**Setup.**
- An OAuth app ("Agent OAuth Test") under a personal account.
- Redirect URI: Composio's v3 callback.
- Driven by an agent in the browser, with an already signed-in account.

**Never done:** generating a client secret, listing on the Marketplace, or authorising anything. The app was deleted the same day.

## Timeline

| Step | Owner | Time | Note |
|---|---|---|---|
| Developer settings → New OAuth app | Agent | <1 min | |
| Name, homepage, redirect URI | Agent | ~1 min | The homepage URL is not verified; up to 10 redirect URIs |
| Register | Agent | <1 min | Created instantly, "0 users" |

**Total ≈ 2 minutes**, with no step that needs a person (beyond being signed in) and no legal acceptance prompt.

## Findings

Screenshots are cropped; account names, emails, avatars and IDs are covered.

<a id="gh1"></a>**GH1 · Expiring user tokens are on by default.** "Expire user access tokens" is ticked for a new app, so agents must handle refresh tokens.

![GH1: Expiring user tokens are on by default](../screenshots/gh1.png)

<a id="gh2"></a>**GH2 · Usable immediately, with no review.** Any GitHub user can authorise the app as soon as it is registered. A Marketplace listing is optional. The app belongs to the account that created it; "Transfer ownership" exists, so create it under the company organisation from the start.

![GH2: Usable immediately, with no review](../screenshots/gh2.png)

<a id="gh3"></a>**GH3 · Users see your app's name and owner.** The authorise screen reads "Authorize {app name}" by {owner} and lists the scopes, e.g. "Personal user data: profile information (read-only)". Composio's name does not appear in the title.

![GH3: Users see your app's name and owner](../screenshots/gh3.png)

<a id="gh4"></a>**GH4 · Trust signals show a new app as new.** The screen says "Authorizing will redirect to https://backend.composio.dev", "Not owned or operated by GitHub", "Created less than a day ago" and "Fewer than 10 GitHub users".

![GH4: Trust signals show a new app as new](../screenshots/gh4.png)

<a id="gh5"></a>**GH5 · Cancelling returns to Composio with "Invalid state".** This is expected when the flow was not started by Composio.

![GH5: Cancelling returns to Composio with "Invalid state"](../screenshots/gh5.png)

## Not tested

GitHub Apps (the alternative GitHub recommends), the organisation approval flow (sourced only: organisation owners must approve OAuth apps when an application policy is active, [S14](../sources.md)), and completing authorisation.
