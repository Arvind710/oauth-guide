# Evidence pack: GitHub

Product: GitHub
Log: docs/evidence/hands-on/github.md
Tested: 2026-12-05

| ID  | Topic          | Fact                                                                                                                                                                                                                                                                        | On-screen text                                        |
| --- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| GH1 | tokens         | A new OAuth app has "Expire user access tokens" ticked by default, so the agent must handle refresh tokens.                                                                                                                                                                 | "Expire user access tokens"                           |
| GH2 | registration   | Registering an OAuth app under a personal account took about 2 minutes with no review and no legal prompt; any GitHub user could authorise it at once, and a Marketplace listing is optional. The app belongs to the account that created it ("Transfer ownership" exists). | "Transfer ownership"                                  |
| GH3 | consent_screen | The authorise screen shows the developer's app name and owner ("Authorize {app}" by {owner}) and lists the scopes, e.g. read-only profile information.                                                                                                                      | "Personal user data: profile information (read-only)" |
| GH4 | consent_screen | The authorise screen shows trust signals for a new app and the redirect domain: "Not owned or operated by GitHub", "Created less than a day ago", "Fewer than 10 GitHub users", "Authorizing will redirect to https://backend.composio.dev".                                | "Fewer than 10 GitHub users"                          |
| GH5 | errors         | Cancelling an authorisation that Composio did not start returns to Composio with "Connection failed: Invalid state"; this is expected.                                                                                                                                      | "Invalid state"                                       |
