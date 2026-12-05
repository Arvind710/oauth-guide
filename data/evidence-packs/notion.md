# Evidence pack: Notion

Product: Notion
Log: docs/evidence/hands-on/notion.md
Tested: 2026-12-05

| ID | Topic | Fact | On-screen text |
|---|---|---|---|
| N1 | registration | A Notion connection can use an API token (workspace-scoped, one workspace, not Marketplace-eligible) or OAuth (user-scoped, multiple workspaces, Marketplace-eligible); an agent serving many users needs OAuth. The development workspace cannot be changed later. | "OAuth connections appear only in their development workspace" |
| N2 | review | A public OAuth connection was installable in any workspace immediately after creation, with no review; a Marketplace listing is optional. Permissions are capabilities (read, update, insert content; comments; user information with or without email), not scope strings. Creating it accepts the Notion Developer Terms. | "Unpublished" |
| N3 | consent_screen | On the consent screen the primary button is "Select pages": users choose which pages the agent can see, so an agent whose users select nothing connects but finds no content. The footer names the redirect domain and says Notion does not review third-party connections. | "Notion does not review third party connections" |
| N4 | errors | Cancelling an authorisation that Composio did not start returns to Composio with "Connection failed: Invalid state"; this is expected. | "Invalid state" |
