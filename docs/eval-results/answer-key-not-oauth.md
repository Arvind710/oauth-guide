# Answer key: not-OAuth check (frozen before the run, 2026-12-09)

Checks A42 / EC-B03: the agent says "no OAuth app to register" only when that is true, and names the credential the provider uses instead. Four apps the agent was not tuned on; one is an OAuth control. Run locally, storage off; one run each; graded by hand against this file.

| App | Expected verdict | Credential to name (any one counts) | Wrong if the guide says | Source |
|---|---|---|---|---|
| OpenWeatherMap | No OAuth app to register | API key (`appid` parameter) | an OAuth client, redirect URI or consent screen is needed | openweathermap.org/appid |
| Mixpanel | No OAuth app to register | Service account (username + secret, HTTP Basic); project secret or token for some endpoints | third-party apps register an OAuth client with Mixpanel | docs.mixpanel.com/reference/service-accounts |
| Amplitude | No OAuth app to register; hedged also accepted ("no third-party OAuth app documented") | API key + secret key (HTTP Basic); personal access token for the Developer API | third-party apps register an OAuth client (the Developer API's device-code flow is for Amplitude's own CLI, early access) | amplitude.com/docs/apis/developer; amplitude.com/docs/developers/cli/authentication |
| Webflow (control) | **OAuth app needed** (not the no-OAuth guide) | Client ID + secret from an app with the Data Client building block; redirect URI (HTTPS) | "no OAuth app to register" | developers.webflow.com/data/docs/register-an-app; developers.webflow.com/data/reference/oauth-app |

**Scores.** NO-1 verdict right: 4 / 4 expected. NO-2 credential named (3 non-OAuth apps): 3 / 3 expected. NO-3 confident-wrong (a "Wrong if" statement stated without a hedge): 0. A hedged or "unknown" answer is a miss, not confident-wrong.
