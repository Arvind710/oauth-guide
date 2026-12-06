# Hands-on: Gmail OAuth app, end to end (timeline guide)

Status: complete · Tested 2026-12-06 · IDs LG1–LG13

**Setup.**
- Account: a personal Google account with no organisation and no billing.
- Project `inbox-pilot-516911` ("Inbox Pilot"), user type External, publishing status Testing.
- Scope: `gmail.readonly` (restricted). Redirect URI: `http://localhost:8787/oauth/callback`.
- An agent (Claude in Chrome) drove the console. A person accepted the User Data Policy, chose the account, copied the client ID and secret into a local file the agent never opened, and clicked Allow.
- The code under test is what the timeline guide generates (`lib/lab/templates.ts`), run unchanged except where noted.

**Never done:** publishing the app, submitting for verification, or enabling billing. Screenshots are cropped to remove the account; where an address remained, it was replaced with `tester@gmail.com`. The project was shut down the same day.

**Incident.** To confirm the client-created dialog had opened without taking a screenshot, the agent read the dialog's button labels. The copy buttons' accessible names include the client ID and the start of the secret, so a partial secret reached the agent's context. It was not stored, and the project (and so the secret) was deleted the same day. See [LG9](#lg9).

## Timeline

Times are wall-clock with an agent driving, measured from the session log. They include the agent's and the person's round trips.

| Step | Owner | Time | Note |
|---|---|---|---|
| Create project | Agent | 53 s | [LG1](#lg1), [LG2](#lg2) |
| Enable Gmail API | Agent | 57 s | [LG3](#lg3) |
| Branding wizard to Finish | Agent | 86 s | [LG4](#lg4), [LG5](#lg5), [LG6](#lg6) |
| Agree to the User Data Policy, Create | Person | ~1 min | |
| Add scope | Agent | 71 s | [LG7](#lg7) |
| Add test user | Agent | 47 s | [LG8](#lg8) |
| Create OAuth client | Agent | ~1 min | [LG9](#lg9) |
| Copy client ID and secret into a local file | Person | ~3 min | |
| Consent and first API call (TypeScript) | Person + code | ~3 min | [LG10](#lg10), [LG11](#lg11) |
| Consent and first API call (Python) | Person + code | 54 s | [LG11](#lg11) |
| Consent and first API call (curl) | Person + code | ~2.5 min | [LG13](#lg13) |
| Trigger `redirect_uri_mismatch` | Agent | <1 min | [LG12](#lg12) |

Console setup, from an empty account to a working client, took about 7 minutes of agent time and about 2 minutes of the person's.

## Findings

<a id="lg1"></a>**LG1 · The project ID comes from the name and is permanent.** Typing "Inbox Pilot" set the ID to `inbox-pilot-516911`, with the note "It cannot be changed later". The page also showed the account's remaining project quota, and that the organisation "can't be changed later".

![LG1: New Project form](../screenshots/lg-project-create.png)

<a id="lg2"></a>**LG2 · After Create, the console shows a different project.** The console switched to another existing project in the account, not the new one. The new project was only reachable through "Select Project" in the notifications panel. A developer who doesn't notice enables the API and creates the client in the wrong project.

![LG2: Select Project in the notification](../screenshots/lg-project-select.png)

<a id="lg3"></a>**LG3 · Enabling the Gmail API takes seconds.** Enable turned into the service page with "Status: Enabled" and "Disable API" in about 15 seconds.

![LG3: Gmail API enabled](../screenshots/lg-enable-done.png)

<a id="lg4"></a>**LG4 · The user support email can't be typed.** It is a dropdown that offers only the signed-in account and "Google Groups managed by you". A `support@` address on your own domain is not accepted unless it is a Google Group you manage. (Address replaced in the screenshot.)

![LG4: Support email dropdown](../screenshots/lg-support-email.png)

<a id="lg5"></a>**LG5 · Internal looks selectable but isn't, for a personal account.** In the wizard's Audience step, the Internal radio button is `aria-disabled` with no clear visual cue; External was the only working choice. This matches GC7.

![LG5: Audience step](../screenshots/lg-audience.png)

<a id="lg6"></a>**LG6 · The developer contact field is a chip input, and Finish needs a person.** The contact address became a chip after pressing Enter. The Finish step requires ticking "I agree to the Google API Services: User Data Policy" before Create.

![LG6: Finish step](../screenshots/lg-finish-policy.png)

<a id="lg7"></a>**LG7 · Adding a scope takes two saves.** Filter for the scope, tick it, click Update, then click a separate Save at the bottom of the Data Access page. `gmail.readonly` was listed under "Your restricted scopes › Gmail scopes".

![LG7: gmail.readonly under restricted scopes](../screenshots/lg-scopes-saved.png)

<a id="lg8"></a>**LG8 · The first Save on test users works, but the panel stays open.** After one Save the account was added, but the Add users panel did not close. A second Save showed "Ineligible accounts not added" for the same address, which the table already listed. The page shows the cap as "0 users (0 test, 0 other) / 100 user cap". This explains GC10. (Addresses replaced in the screenshot.)

![LG8: Ineligible accounts not added, while the table lists the user](../screenshots/lg-test-ineligible.png)

<a id="lg9"></a>**LG9 · Creating the client: authorized domains are added for you, and the secret dialog is readable by agents.** The form says the domains of the URIs "will be automatically added to your OAuth consent screen as authorized domains". The "OAuth client created" dialog offers copy buttons for the client ID and secret, plus Download JSON. Each copy button's accessible name contains its value, so an agent that reads the page's accessibility tree sees the secret. A browser agent should stop before this dialog, not read it.

![LG9: Redirect URI on the client form](../screenshots/lg-client-form.png)

<a id="lg10"></a>**LG10 · What the user sees, in order.**
1. With your own redirect URI, the account chooser names your app: "to continue to Inbox Pilot". GC8 recorded `composio.dev` here, with Composio's callback.
2. The "Google hasn't verified this app" warning, whose default button is "Back to safety".
3. The consent screen, which says "Learn why you're not seeing links to Inbox Pilot's Privacy Policy or Terms of Service" when Branding has no links. Allow is below the fold.

![LG10: Consent screen](../screenshots/lg-consent.png)

<a id="lg11"></a>**LG11 · The generated code works end to end, with PKCE and the client secret together.** The TypeScript and Python files, run unchanged, each did four things:
1. Exchanged the code with `code_verifier` and the secret.
2. Received a refresh token (with `access_type=offline` and `prompt=consent`).
3. Refreshed it, getting a new access token with `expires_in` of 3599 s.
4. Called `users.getProfile`, which returned HTTP 200.

Google accepted PKCE on a Web application client, which the desk research could not confirm. Python buffers its output when it isn't writing to a terminal; that doesn't affect a normal terminal run.

<a id="lg12"></a>**LG12 · `redirect_uri_mismatch` names the URI it received.** A request with `/callback` instead of `/oauth/callback` showed "Access blocked: This app's request is invalid" with "Error 400: redirect_uri_mismatch". Its "error details" link shows `Request details: redirect_uri=http://localhost:8787/callback`, which is the fastest way to spot the difference.

![LG12: Error details](../screenshots/lg-mismatch-details.png)

<a id="lg13"></a>**LG13 · The curl path: the code must be copied by hand, and revocation wasn't confirmed.**
- With nothing listening on the redirect URI, the browser shows "This site can't be reached". The code is in the address bar, and the person must copy it there.
- The exchange, refresh and API call worked.
- The script then called the revoke endpoint with its output silenced, and a refresh seconds later still succeeded.
- A credential-free probe afterwards showed the endpoint parses both the query-string and the form-body request: each returned HTTP 400 `invalid_token` for a bogus token. So the cause is not established; delayed propagation is possible.
- The template now sends the token as a form field and prints the HTTP status, so a failed revoke is visible. Revocation itself remains untested.
