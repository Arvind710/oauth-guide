# Hands-on: Notion public connection

Status: complete · Tested 2026-12-05 · IDs N1–N4

**Setup.**
- A connection ("Agent OAuth Test"): OAuth, installable in any workspace.
- Redirect URI: Composio's v3 callback.
- Driven by an agent in the browser. A person accepted the Notion Developer Terms by clicking Create.

**Never done:** revealing the client secret (masked), publishing to the Marketplace, or authorising anything. The connection was deleted the same day.

## Timeline

| Step | Owner | Time | Note |
|---|---|---|---|
| Developer tools → Developer connections | Agent | <1 min | "OAuth connections appear only in their development workspace" |
| Name, workspace, method; installable in; redirect URI | Agent | ~2 min | [N1](#n1); HTTPS only, no fragments, wildcards or public IPs |
| Create (accepts the Notion Developer Terms) | Person | — | |
| Result page | Agent | <1 min | [N2](#n2) |

**Total ≈ 3 minutes**, with one step only a person can do (terms).

## Findings

Screenshots are cropped; account names, emails, avatars and IDs are covered.

<a id="n1"></a>**N1 · Pick OAuth, not an API token, for an agent with many users.** An API token is workspace-scoped (one workspace) and not eligible for the Marketplace. OAuth is user-scoped, works across workspaces and is eligible. The development workspace cannot be changed later.

![N1: Pick OAuth, not an API token, for an agent with many users](../screenshots/n1.png)

<a id="n2"></a>**N2 · Usable at once, with capabilities instead of scopes.** The connection is installable in any workspace immediately; a Marketplace listing is optional (status "Unpublished"). The page gives a ready-made authorization URL. Permissions are capabilities (read, update or insert content; comments; user information with or without email), not scope strings.

![N2: Usable at once, with capabilities instead of scopes](../screenshots/n2.png)

<a id="n3"></a>**N3 · Users pick the pages the agent can see.** The consent screen reads "Connect with {connection name}" and has a workspace switcher. Its primary button is "Select pages", not "Allow". The footer says "Make sure you trust {name} (backend.composio.dev)… Notion does not review third party connections." If users select no pages, the agent connects but finds nothing, so tell users what to share.

![N3: Users pick the pages the agent can see](../screenshots/n3.png)

<a id="n4"></a>**N4 · Cancelling returns to Composio with "Invalid state".** This is expected when the flow was not started by Composio.

![N4: Cancelling returns to Composio with "Invalid state"](../screenshots/n4.png)

## Not tested

Completing the page picker; a Marketplace submission (sourced only: 5–10 business days, [S13](../sources.md)).
