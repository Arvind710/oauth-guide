# Hands-on: Notion OAuth connection, end to end (timeline guide)

Status: complete · Tested 2026-12-06 · IDs LNO1–LNO12

**Setup.**
- Account: a Notion account in a personal workspace with no connections.
- Connection "oauth-path Notion test": OAuth, installable in any workspace, redirect URI `http://localhost:8787/oauth/callback`. Capabilities: Read content, and user information without email.
- An agent (Claude in Chrome) drove the Developer portal. A person clicked Create connection (accepting the Notion Developer Terms), copied the client secret into a local `.env` file the agent never opened, and selected one test page.
- The code under test is what the timeline guide generates (`lib/lab/templates.ts`). It ran unchanged apart from the fix in [LNO7](#lno7); the agent supplied the environment variables.

**Never done:** publishing to the Marketplace or revealing the client secret on screen. Screenshots are cropped; the workspace name, the default connection name (the account's name) and the client ID are blurred. The connection was deleted the same day.

**Earlier test.** The library guide's Notion test (N1–N4 in [notion.md](notion.md)) created a connection and stopped at the consent screen. This run completes the flow with the guide's own code.

## Timeline

Times are wall-clock from the session log, including round trips.

| Step | Owner | Time | Note |
|---|---|---|---|
| New connection, fill in the form | Agent | 43 s | [LNO1](#lno1), [LNO2](#lno2) |
| Create connection (accepts the Developer Terms) | Person | <1 min | |
| Set capabilities | Agent | ~15 s | [LNO3](#lno3), [LNO4](#lno4) |
| Copy the client secret into `.env` | Person | ~3 min | [LNO5](#lno5) |
| Select pages, Allow access; tokens, refresh, first call (TypeScript) | Person + code | ~3.5 min | [LNO6](#lno6), [LNO7](#lno7) |
| Second run (Python) | Person + code | ~1.5 min | [LNO7](#lno7), [LNO8](#lno8) |
| Cancel; unregistered redirect URI; token errors | Agent | ~2 min | [LNO9](#lno9)–[LNO11](#lno11) |
| Delete the connection | Agent | <1 min | [LNO12](#lno12) |

From an empty Developer connections page to a working connection took about 9 minutes, most of it the person's steps.

## Findings

<a id="lno1"></a>**LNO1 · The New connection dialog.** Developer tools › Developer connections › **New connection** opens a dialog: Connection name (it suggests "{your name}'s connection"), Development workspace ("This can't be changed later"), and Authentication method. **API token** reads "Workspace-scoped static API token… Limited to 1 workspace and not Marketplace-eligible"; **OAuth** reads "User-scoped OAuth 2.0… Supports multiple workspaces and is Marketplace-eligible". A **Token expiration** setting (marked New, default "No expiration") shows only while API token is selected.

![LNO1: the dialog with API token selected and Token expiration](../screenshots/lno-form-api-token.png)

<a id="lno2"></a>**LNO2 · Installable in, redirect URIs and the terms.** With OAuth chosen, **Installable in** offers "Any workspace" or "Or select 1 or more workspaces"; after creation it shows as "Public". **Redirect URIs** is a chip input: type the URI and pick it from the list. `http://localhost:8787/oauth/callback` was accepted, although the connection page's help text says users are redirected "to one of these HTTPS URLs" and that redirect URLs "can't include URL fragments, relative paths, wildcards, or public IP addresses". The button is **Create connection**, under "By creating a connection, you agree to Notion's Developer Terms."

![LNO2: the dialog ready to create](../screenshots/lno-form.png)

![LNO1–LNO2: filling in the dialog (recording; workspace blurred)](../screenshots/lno-create.gif)

<a id="lno3"></a>**LNO3 · The connection page.** Display information (name, icon, "Unpublished" with "Publish to Marketplace"), OAuth connection (redirect URIs, Client ID, Client secret masked, a ready-made Authorization URL, and a "Duplicate a Notion page to a user's workspace during OAuth" checkbox), Installation scope, Capabilities, and a Danger zone. The library's "Notion URL for optional template" field is now that checkbox.

![LNO3: the connection page (client ID blurred)](../screenshots/lno-connection.png)

<a id="lno4"></a>**LNO4 · Capabilities start broad, and save at once.** A new connection had **Read, Update and Insert content** ticked, comments unticked, and user capabilities set to **"Read user information including email addresses"**. User capabilities are one choice of three (none, without email, including email). Each change saved immediately ("Connection updated"); there is no Save button.

![LNO4: default capabilities on a new connection](../screenshots/lno-capabilities.png)

<a id="lno5"></a>**LNO5 · The secret can be copied without showing it.** The Client secret is masked, with an eye icon and a copy button. The copy button copies it while it stays masked, so an agent reading the page never sees it.

<a id="lno6"></a>**LNO6 · The consent screen.** "Connect with oauth-path Notion test", with a workspace switcher at the top, then "oauth-path Notion test already has the following permissions": **View pages you select** and **View workspace users** (the two capabilities, in plain words). Buttons: **Cancel** and **Select pages**. Footer: "Make sure you trust oauth-path Notion test (localhost:8787)… Notion does not review third party connections". After Select pages, the person ticked one page and clicked Allow access.

![LNO6: Notion's consent screen (workspace blurred)](../screenshots/lno-consent.png)

<a id="lno7"></a>**LNO7 · The generated code works end to end; the token response has no `expires_in`.** The TypeScript file printed "Code exchanged", "Refresh token received: true", then "New access token expires in undefined s", and "Notion GET /v1/users/me: 200 { type: 'bot', name: 'oauth-path Notion test' }". Notion's token response has no `expires_in`, so the Python file would have failed on that line. The generator now prints "Refreshed: new access and refresh tokens received (save both)" for providers without `expires_in`; the Python file, regenerated, ran end to end the same way.

<a id="lno8"></a>**LNO8 · Every authorization shows the consent screen.** A second authorization for the same connection showed the consent screen and page picker again (GitHub skips it, [LGH7](github-lab.md#lgh7)). Users can share more pages by connecting again.

<a id="lno9"></a>**LNO9 · Cancel returns `access_denied`.** Clicking Cancel redirected to the callback with `error=access_denied` and the state; the code printed "consent: access_denied".

<a id="lno10"></a>**LNO10 · An unregistered redirect URI.** Authorizing with `http://localhost:9999/wrong` showed "Something went wrong. Missing or invalid redirect_uri. See developer docs for more help." with a Cancel button.

![LNO10: Notion's page for an unregistered redirect URI](../screenshots/lno-redirect-error.png)

<a id="lno11"></a>**LNO11 · Token errors.** With the real client ID and secret:
- a code that isn't a UUID: HTTP 400 `{"error":"invalid_request","error_description":"Auth code must be a valid UUID"}`;
- a made-up UUID code: HTTP 403 `{"error":"test_env_error","error_description":"Invalid token redirection params"}`, with or without the right redirect URI;
- a made-up refresh token: HTTP 400 `{"error":"invalid_grant","error_description":"Invalid refresh token"}`;
- wrong client credentials: HTTP 401 `{"error":"invalid_client"}`.

<a id="lno12"></a>**LNO12 · Deleting the connection.** The Danger zone says deleting "permanently revokes its access for everyone who has installed it"; the dialog "Delete connection?" says it "will be deactivated and removed from all workspaces it has been added to". After **Delete this connection**, the list showed "No connections yet".

## Corrections

| Source | Said | Observed |
|---|---|---|
| Library claim `s-template` | Add a template URL in "Notion URL for optional template" under Basic information | A checkbox, "Duplicate a Notion page to a user's workspace during OAuth" ([LNO3](#lno3)); the timeline guide drops the claim |
| Earlier log ([notion.md](notion.md), timeline) | Redirect URIs: HTTPS only | `http://localhost` was accepted ([LNO2](#lno2)); the help text still says HTTPS |
| Library claim `s-portal-location` (tagged unverified) | The portal is at app.notion.com/developers/connections | Confirmed |

## Not tested

A Marketplace listing, a connection installable only in selected workspaces, whether the Installation scope shown on the connection page can be changed (Notion's docs say it can't), the template option, and the curl variant.
