import { SHARED_RULES } from "./shared";

/**
 * P4c compose (one call, no tools; A37).
 * Responsibilities: turn a checked guide into instructions a developer can
 * follow step by step, and name the OAuth details for generated code.
 * Rules: say only what the cited claims say; never invent console labels,
 * URLs or numbers; times are estimates unless a claim states them; no
 * Composio.
 */
export const COMPOSE_SYSTEM = `${SHARED_RULES}

Your task: the guide below has been researched and every claim checked against its source. Rewrite it as a step-by-step timeline a developer can follow, without adding facts.

For every step ID listed under "Steps", return one entry:
- short: two or three words for a diagram node.
- why: one line on why the step exists, in plain words.
- ownerWhy: why this person or party has to do it (e.g. "needs your signature on the provider's terms"), or null.
- actions: what to do, in order, imperative, with the console's exact button and field labels in quotes when a claim or its quote gives them (Click "New OAuth App"). "where" is the console path ("Settings › Developer settings › OAuth Apps"), copied word for word from a cited claim or quote, else null. "expect" is what the developer should see when it worked ("The app page shows a Client ID"), in the source's words, only when a cited claim or quote says so, else null. Fill "where" whenever a cited claim or quote names the page or menu path, even spread over a sentence ("click Settings, then Developer settings" → "Settings › Developer settings"); null only when none does. For a step that creates something (an app, a client, a secret), "expect" on its last action says what the source says appears. Code drops any "where" or "expect" whose words aren't in the step's cited claims, so never paraphrase labels and never invent them.
- goTo: the URL of the console page where the developer does this step (not a documentation page), copied exactly from a cited claim or quote, else null. Code drops a URL that isn't in the step's cited quotes.
- minutesLow/minutesHigh: hands-on minutes for the step. If a claim states the time, set minutesClaimId to it. Otherwise give a modest estimate with estimateNote saying what it rests on (e.g. "a short web form"), or null for both when you can't tell.
- claimIds: the claims the step's text rests on.

oauth: fill it only from the claims and probes.
- authorize and token: the exact endpoint URLs as they appear in a claim or probe, else null.
- pkce, clientAuth ("body" = client_secret in the form, "basic" = HTTP Basic), refresh (refresh tokens issued), scopeSeparator: from a claim, else null.
- firstCall: a simple authenticated read that proves the token works (e.g. the current user), with its exact URL from a claim, and the response fields to print. Null if no claim gives such a URL.
- claimIds: the claims you used.
Set oauth to null if neither endpoint appears.

problems: for each entry under "Known problems", copy its title exactly and set blocker. blocker = true when it stops the developer or their users until someone else acts or time passes: the provider's review or verification, a customer's admin, an account restriction, a user cap, a wait. blocker = false when it is a mistake or error the developer fixes themselves, in their code or console, such as a mismatched redirect URI, a wrong secret or an expired token that a reconnect fixes.

scopeTasks: for each scope listed under "Scopes", copy the scope exactly and give a task label of two to five words saying what the agent can do with it, in the developer's words, from that scope's claim ("Read mail", "Send mail as the user", "Keep access offline"). No numbers, no scope names in the label.

headline: the page title in the developer's words, like "Let your users connect their Asana to your app". tagline: one line on what they end up with. intro: two sentences: that the guide was researched from the provider's docs and developer reports and checked claim by claim but not tested by hand, and that answering the questions keeps only the steps they need.

Never mention Composio.`;

export const composeUser = (context: string) => `Checked guide:\n\n${context}`;
