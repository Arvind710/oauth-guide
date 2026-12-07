// Builds data/lab/gmail.json: the Gmail timeline guide (prototype).
// Library claims are copied in by ID (a copy, not a link: the library guide stays untouched);
// new claims come from the desk research and the hands-on session of 2026-12-06.
// Run: node scripts/lab/build-gmail.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { addLinks, markNotTried } from "./lib.mjs";

const lib = JSON.parse(readFileSync("data/library/gmail.json", "utf8"));
const byId = new Map();
(function walk(o) {
  if (Array.isArray(o)) return o.forEach(walk);
  if (o && typeof o === "object") {
    if (o.id && o.text && o.tag && o.sources) return void byId.set(o.id, o);
    Object.values(o).forEach(walk);
  }
})(lib.sections);

const used = new Set();
/** Copy a library claim. Composio-referencing claims are refused (retired from this design). */
function copy(id) {
  const c = byId.get(id);
  if (!c) throw new Error(`no library claim ${id}`);
  if (/composio/i.test(JSON.stringify(c))) throw new Error(`${id} references Composio`);
  if (used.has(id)) throw new Error(`${id} used twice`);
  used.add(id);
  return structuredClone(c);
}

const D = "2026-12-06";
const SRC = {
  CP: ["https://developers.google.com/workspace/guides/create-project", "Create a Google Cloud project"],
  CC: ["https://developers.google.com/workspace/guides/configure-oauth-consent", "Configure the OAuth consent screen"],
  WS: [
    "https://developers.google.com/identity/protocols/oauth2/web-server",
    "Using OAuth 2.0 for Web Server Applications",
  ],
  O2: ["https://developers.google.com/identity/protocols/oauth2", "Using OAuth 2.0 to Access Google APIs"],
  AUD: ["https://support.google.com/cloud/answer/15549945", "Manage app audience"],
  VR: ["https://support.google.com/cloud/answer/13464321", "Sensitive scope verification"],
  VX: ["https://support.google.com/cloud/answer/13461325", "When is verification not needed?"],
  UNV: ["https://support.google.com/cloud/answer/7454865", "Unverified apps"],
  GP: [
    "https://developers.google.com/workspace/gmail/api/reference/rest/v1/users/getProfile",
    "Method: users.getProfile",
  ],
  BP: ["https://developers.google.com/identity/protocols/oauth2/resources/best-practices", "OAuth 2.0 best practices"],
  ADM: [
    "https://support.google.com/a/answer/7281227",
    "Control which third-party & internal apps access Google Workspace data",
  ],
  HO: ["https://github.com/Arvind710/oauth-guide/blob/main/docs/evidence/hands-on/google.md", "Hands-on log: Google"],
  LAB: [
    "https://github.com/Arvind710/oauth-guide/blob/main/docs/evidence/hands-on/google-lab.md",
    "Hands-on log: Gmail end to end",
  ],
};
/** A new claim with one source. `src` is a SRC key; `anchor` appends #anchor (hands-on). */
function claim(id, text, tag, src, quote, anchor) {
  if (used.has(id)) throw new Error(`${id} used twice`);
  used.add(id);
  const [url, title] = SRC[src];
  return {
    id,
    text,
    tag,
    sources: [{ url: anchor ? `${url}#${anchor}` : url, title, retrievedAt: D, quote }],
    lastChecked: D,
    check: { status: "confirmed" },
  };
}
const media = (file, ref, alt, caption) => ({ file, ref, alt, caption });
const STOP =
  "Stop and ask me before you accept any terms or policy, click Allow on a consent screen, publish the app, submit anything for review, or enable billing. Never show, copy or store the client secret.";
const task = (body) => `${body}\n\n${STOP}`;

const PUBLIC = { audience: ["public"] };
const EXTERNAL = { audience: ["testing", "public"] };
const REVIEWED = { audience: ["public"], rating: ["sensitive", "restricted"] };

/** Gmail's drafts: {{placeholders}} are the reader's details; {{scope…}} lists come from the chosen scopes. */
const DRAFTS = [
  {
    key: "config",
    lang: "text",
    title: "Values to paste into the console",
    use: "Each line is a console field and the exact value to enter.",
    body: [
      "Branding",
      "  App name: {{appName}}",
      "  User support email: pick your Google account, or a Google Group you manage (it is a dropdown)",
      "  App home page: https://{{domain}}",
      "  App privacy policy link: https://{{domain}}/privacy",
      "  Authorized domains: {{domain}}",
      "  Developer contact email: {{supportEmail}}   (press Enter to make it a chip)",
      "Data access (scopes)",
      "{{scopeConfigLines}}",
      "Clients › Create client",
      "  Application type: Web application",
      "  Name: {{appName}} web",
      "  Authorized JavaScript origins: (leave empty for a server-side flow)",
      "  Authorized redirect URIs: {{redirectUri}}",
    ].join("\n"),
  },
  {
    key: "limited-use",
    lang: "text",
    title: "Limited Use disclosure",
    use: "Put this on your homepage or privacy policy, where users can see it. Google's pages read do not prescribe exact wording; this is the wording developers commonly use.",
    body: "{{appName}}'s use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy (https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.",
  },
  {
    key: "privacy-section",
    lang: "markdown",
    title: "Privacy policy section: Google user data",
    use: "Add to the privacy policy hosted on your homepage's domain. Google rejects generic policies that never mention Google user data. Have it reviewed; this is a starting draft, not legal advice.",
    body: `## Google user data

{{appName}} accesses your Gmail data only after you connect your Google account and grant permission.

**What we access.** {{scopeLabelList}}.

**How we use it.** {{appName}} {{purpose}}. We use Google user data only to provide and improve these user-facing features.

**Storage.** We store OAuth tokens encrypted at rest. We keep message content only as long as needed to provide the feature, and delete it when you disconnect.

**Sharing.** We do not sell Google user data, use it for advertising, or let humans read it, except with your consent, for security purposes, to comply with law, or when aggregated and anonymised for internal operations.

**Your control.** Disconnect at any time in {{appName}}'s settings or at https://myaccount.google.com/permissions; we then delete your tokens and stored Gmail data.

{{appName}}'s use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.

Contact: {{supportEmail}}`,
  },
  {
    key: "justification",
    lang: "text",
    title: "Scope justifications for the verification form",
    use: "One per scope. Google asks why each scope is needed and why a narrower one won't do. Edit the feature names to match your app.",
    body: "{{scopeJustifications}}",
  },
  {
    key: "video-script",
    lang: "markdown",
    title: "Demo video shot list",
    use: "Record in English, show the real app, upload as an unlisted video and paste the link into the form.",
    body: `1. Open https://{{domain}} and show the app name **{{appName}}** and the privacy policy link.
2. Start "Connect Gmail" in the app.
3. Show the browser address bar on Google's consent screen (it carries your client ID), then the full consent screen with the app name and every requested scope.
4. Grant access.
{{scopeDemoSteps:5}}
{{afterScopeDemo:5}}. Show where a user disconnects, and say what happens to their data.`,
  },
  {
    key: "pilot-brief",
    lang: "text",
    title: "Message to pilot users (before they connect)",
    use: "Send to each test user. Without it, many click 'Back to safety' on Google's warning.",
    body: `Hi,

Thanks for trying {{appName}}. When you click "Connect Gmail", Google will show a screen saying "Google hasn't verified this app" because we're still in testing. That's expected for apps in testing.

To continue: check the app name says {{appName}}, click "Continue", then review and allow the permissions. {{appName}} {{purpose}}.

Access expires after 7 days while we're in testing, so you may be asked to reconnect. You can remove access any time at https://myaccount.google.com/permissions.

Questions: {{supportEmail}}`,
  },
  {
    key: "admin-note",
    lang: "text",
    title: "Note to a customer's Google Workspace admin",
    use: "Forward to a customer whose users get admin_policy_enforced or can't connect.",
    body: `Subject: Allow {{appName}} to access Gmail for your users

Hi,

Some of your users want to connect {{appName}} to Gmail. Your Google Workspace settings currently block it. To allow it:

1. Admin console › Security › Access and data control › API controls › Manage App Access.
2. Find {{appName}} by name or by OAuth client ID [paste your client ID].
3. Set access to Trusted (or Limited, if your policy allows unrestricted services only).

What {{appName}} accesses: {{scopeShortList}}. It {{purpose}}. Privacy policy: https://{{domain}}/privacy.

Questions: {{supportEmail}}`,
  },
  {
    key: "reviewer-reply",
    lang: "text",
    title: "Reply to a Google reviewer",
    use: "Reply on the same email thread. Answer each point they raise, in order; change only what they asked about.",
    body: `Hello,

Thank you for reviewing {{appName}} (project [project ID]). Point by point:

1. [Their point]: [what you changed, with the exact URL or timestamp]
2. [Their point]: [...]

Scopes requested: {{scopeShortList}}. Each is used as shown in the demo video at [timestamps]; we chose them because {{appName}} {{purpose}} and no narrower scope supports this.

Homepage: https://{{domain}} · Privacy policy: https://{{domain}}/privacy

Best regards,
[Name], {{appName}}`,
  },
  {
    key: "dns-record",
    lang: "text",
    title: "DNS record for domain verification",
    use: "Search Console gives you the exact token; add it as a TXT record at your DNS provider, then click Verify.",
    body: `Type: TXT
Host / name: @ (the root of {{domain}})
Value: google-site-verification=<token from Search Console>
TTL: default`,
  },
];

const phases = [
  {
    id: "decide",
    kind: "core",
    title: "Decide what you need",
    summary:
      "Four choices made before you open a console. Together they decide whether Google reviews your app, how long that takes and what it costs. Your answers to the three questions at the top set them; the whole guide follows.",
    steps: [
      {
        id: "need-app",
        short: "Need own app?",
        owner: "you-only",
        effort: "low",
        title: "Confirm you need your own Google OAuth app",
        why: "Your agent reads or sends mail as your users. Google only hands out that access to an OAuth client registered in a Google Cloud project you own, and users see that client's name when they connect.",
        ownerWhy: "A product decision.",
        time: { activeMin: [2, 5], basis: "Estimate: a decision, no console work." },
        actions: [
          {
            do: "If your users connect their own Gmail accounts to your agent, you need an OAuth client of type Web application in your own project. That is this guide.",
          },
          {
            do: "If the agent only ever touches mailboxes in your own Google Workspace, you can stay Internal and skip Google's review (choose “My organisation only” below).",
          },
        ],
        claims: [copy("s-consent-required")],
      },
      {
        id: "account",
        short: "Account type",
        owner: "you-only",
        effort: "low",
        title: "Choose the Google account that will own the project",
        why: "It decides whether the Internal option (no review) exists at all, and who receives Google's review emails.",
        ownerWhy: "Your account and organisation.",
        time: {
          activeMin: [2, 10],
          basis: "Estimate: choosing the account; longer if you first need a Workspace account.",
        },
        actions: [
          {
            do: "Use a Google Workspace account in your company's organisation if you have one: it unlocks the Internal user type, and the project belongs to the company, not a person.",
          },
          { do: "A personal @gmail.com account works for Testing and for public launch, but never for Internal." },
          {
            do: "Add a second owner or editor later (IAM): review emails go to project owners and editors, so a shared inbox avoids missed reviewer questions.",
          },
        ],
        media: [
          media(
            "gc7.png",
            "GC7",
            "Audience page with the Make internal button disabled and the test-user cap",
            "With a personal account, “Make internal” is disabled. Test users count toward a 100-user cap for the app's lifetime.",
          ),
        ],
        pitfalls: [
          {
            what: "A personal account cannot make the app Internal.",
            error: "Make internal (disabled)",
            fix: "Create the project from a Workspace account, or plan for Testing → public verification instead.",
            claimIds: ["v-private-prereq-workspace"],
            blocker: true,
          },
        ],
        claims: [
          copy("v-private-prereq-workspace"),
          claim(
            "review-email",
            "Google's review team writes only to the project's owners and editors, by email.",
            "S",
            "VX",
            "All communications with the OAuth review team will occur over email to the project owners and project editors.",
          ),
        ],
      },
      {
        id: "audience",
        short: "Audience",
        owner: "you-only",
        effort: "low",
        title: "Choose who will connect: testers, your organisation, or the public",
        why: "Review is triggered by the audience, not by creating the app.",
        ownerWhy: "A product decision.",
        time: { activeMin: [2, 5], basis: "Estimate: a decision, no console work." },
        actions: [
          { do: "Testers only: up to 100 named Google accounts, no review, tokens expire every 7 days." },
          { do: "My organisation only (Internal): everyone in your Workspace, no review for any Gmail scope." },
          {
            do: "Anyone (public): any Google account; sensitive or restricted Gmail scopes need Google's verification first.",
          },
        ],
        media: [
          media(
            "gc1.png",
            "GC1",
            "Audience choice in the Branding wizard",
            "Choosing External says only that you “may need to verify your app”; nothing here says which scopes trigger review.",
          ),
        ],
        claims: [
          copy("s-external-audience"),
          claim(
            "aud-test-cap",
            "In Testing, only listed test users can connect, up to 100.",
            "S",
            "AUD",
            "limited to up to 100 test users listed in the OAuth consent screen",
          ),
          copy("s-internal-no-review"),
          copy("v-public-trigger"),
        ],
      },
      {
        id: "scopes",
        short: "Scopes",
        owner: "done-for-you",
        effort: "low",
        title: "Pick the narrowest Gmail scopes",
        why: "The most sensitive scope you request sets the review tier: none, verification, or verification plus a paid security assessment.",
        ownerWhy: "Tick what your agent needs in the three questions at the top; the guide works out the rest.",
        time: { activeMin: [5, 15], basis: "Estimate: mapping features to scopes." },
        actions: [
          {
            do: "In the three questions at the top, tick only what your agent needs to do with Gmail. The rating shown is the strictest one among them.",
          },
          {
            do: "Prefer gmail.send (sensitive) if your agent only sends: it avoids the security assessment that every restricted scope requires.",
          },
          { do: "Never request https://mail.google.com/ unless you must permanently delete mail bypassing Trash." },
        ],
        media: [
          media(
            "gc4.png",
            "GC4",
            "Data access page listing Gmail scopes by tier",
            "In one project the console showed gmail.send as sensitive and gmail.readonly as restricted.",
          ),
        ],
        pitfalls: [
          {
            what: "Restricted scopes (read, modify, compose, metadata, full access) add a third-party security assessment and yearly re-verification.",
            fix: "Drop to gmail.send or gmail.labels if the feature allows; otherwise budget the assessment now (step “Line up a security assessor”).",
            claimIds: ["s-scope-tiers"],
          },
        ],
        claims: [copy("s-scope-tiers"), copy("s-scope-console"), copy("s-scope-narrow"), copy("v-opt-send")],
      },
    ],
  },
  {
    id: "prepare",
    kind: "parallel",
    title: "Start the slow parts now",
    summary:
      "Public launch only. Google checks your homepage, privacy policy and domain ownership before it looks at scopes, and an assessor's calendar can be weeks out. Start these in parallel with the build.",
    steps: [
      {
        id: "homepage",
        short: "Homepage + policy",
        owner: "your-agent",
        effort: "medium",
        when: PUBLIC,
        title: "Publish a homepage and a privacy policy on your own domain",
        why: "Google rejects apps whose policy is on another domain, is generic, or doesn't mention Google user data.",
        ownerWhy: "Your coding agent can write and deploy both pages; you review the policy.",
        time: { activeMin: [60, 240], basis: "Estimate: page build plus policy review." },
        actions: [
          {
            do: "Publish a public homepage at {{homepage}} that names {{appName}}, says what it does, and links to the privacy policy. It must not be only a login page.",
          },
          {
            do: "Publish the privacy policy at {{privacyUrl}}, on the same domain, using the generated section below.",
          },
          { do: "Put the Limited Use disclosure on the homepage or in the policy, where users see it." },
        ],
        artifacts: ["privacy-section", "limited-use"],
        agentTask: task(
          "In my web app's repository, add a public homepage at / for {{appName}} that describes the product and links to /privacy, and a privacy policy page at /privacy containing the section I paste below. Use the existing styling. Deploy to {{homepage}} and confirm both pages load without logging in.",
        ),
        pitfalls: [
          {
            what: "Privacy policy hosted on a different domain from the homepage.",
            fix: "Host both on {{domain}}; link the same policy URL from the homepage and the consent screen.",
            claimIds: ["pp-same-domain"],
            blocker: true,
          },
          {
            what: "A generic policy that never mentions Google user data.",
            fix: "Use the generated “Google user data” section and adapt it to what you actually store.",
            claimIds: ["s-chk-privacy"],
            blocker: true,
          },
        ],
        claims: [
          claim(
            "pp-same-domain",
            "The privacy policy must be on the same domain as the homepage.",
            "S",
            "VR",
            "The Privacy Policy should be hosted within the domain that hosts your homepage.",
          ),
          copy("s-chk-privacy"),
          copy("s-chk-homepage"),
        ],
      },
      {
        id: "domain",
        short: "Verify domain",
        owner: "you-only",
        effort: "low",
        when: PUBLIC,
        title: "Verify your domain in Google Search Console",
        why: "Every authorized domain on the consent screen must be proven yours, by a project owner or editor.",
        ownerWhy: "Needs your DNS provider account and your Google login.",
        time: { activeMin: [10, 20], waitDays: [0, 1], basis: "Estimate; DNS changes usually apply within hours." },
        actions: [
          {
            do: "Open Search Console and add a Domain property for {{domain}}.",
            url: "https://search.google.com/search-console",
            where: "Search Console › Add property › Domain",
          },
          {
            do: "Add the TXT record it shows at your DNS provider (template below), then click Verify.",
            expect: "“Ownership verified”.",
          },
          {
            do: "Use the same Google account that owns the Cloud project, or add that account as an owner in Search Console.",
          },
        ],
        artifacts: ["dns-record"],
        pitfalls: [
          {
            what: "The domain was verified by an account that isn't an owner or editor on the Cloud project.",
            fix: "Add the project owner as a verified owner in Search Console › Settings › Users and permissions.",
            claimIds: ["sc-owner"],
            blocker: true,
          },
        ],
        claims: [
          claim(
            "sc-owner",
            "A project owner or editor must verify each authorized domain in Search Console.",
            "S",
            "VR",
            "An account listed as a project owner or editor on your GCP account must verify ownership of the authorized domain using Google Search Console.",
          ),
        ],
      },
      {
        id: "assessor",
        short: "Line up assessor",
        owner: "you-only",
        effort: "medium",
        when: { audience: ["public"], rating: ["restricted"] },
        title: "Line up a security assessor (restricted scopes)",
        why: "Restricted Gmail scopes need a yearly CASA security assessment by an authorized lab; Google charges nothing, the lab does.",
        ownerWhy: "You choose and pay the lab.",
        time: { activeMin: [60, 180], basis: "Estimate: comparing labs and quotes." },
        actions: [
          {
            do: "Shortlist labs authorized by the App Defense Alliance for CASA, and ask each for price and lead time.",
          },
          {
            do: "Google's Trust and Safety team tells you when to start the assessment, after reviewing your submission; book the lab so you can start right away.",
          },
        ],
        pitfalls: [
          {
            what: "Assessment cost is not set by Google: vendors report anywhere from $0 (self-serve tier) to $75,000.",
            fix: "Get quotes early; if cost is prohibitive, revisit scopes (gmail.send has no assessment).",
            claimIds: ["s-cost-vendor"],
          },
        ],
        claims: [copy("s-casa-lab"), copy("s-cost-google"), copy("s-cost-vendor"), copy("s-casa-time")],
      },
    ],
  },
  {
    id: "console",
    kind: "core",
    title: "Set up the Google Cloud project",
    summary:
      "About 7 minutes of forms when an agent drives (measured), plus about 2 minutes of yours. Any agent that can use your signed-in browser (Claude in Chrome, ChatGPT agent, a Playwright MCP…) can fill every form; you step in for the policy and the client secret.",
    steps: [
      {
        id: "project",
        short: "Create project",
        owner: "your-agent",
        effort: "low",
        title: "Create a Google Cloud project",
        why: "The project holds the API, the consent screen and the OAuth client.",
        ownerWhy: "On a first visit, you accept the Google Cloud terms yourself.",
        time: { activeMin: [2, 5], basis: "Estimate: a short console form." },
        actions: [
          {
            do: "Open the project creation page.",
            url: "https://console.cloud.google.com/projectcreate",
            where: "Menu › IAM & Admin › Create a project",
          },
          {
            do: "Enter the project name and check the project ID below it.",
            values: [{ field: "Project name", value: "{{appName}}" }],
            expect: "The project ID is derived from the name; edit it now if you want a different one.",
          },
          {
            do: "Choose the organisation as Location if you use Workspace; otherwise leave “No organisation”. Click Create.",
          },
        ],
        agentTask: task(
          "In Google Cloud console (console.cloud.google.com/projectcreate), create a project named “{{appName}}”. Use my Workspace organisation as the location if one is offered. Tell me the project ID when done.",
        ),
        pitfalls: [
          {
            what: "The project ID is permanent.",
            fix: "Pick it before clicking Create; to change it later you need a new project.",
            claimIds: ["project-id"],
          },
        ],
        claims: [
          claim(
            "project-id",
            "The project ID can't be changed after the project is created.",
            "S",
            "CP",
            "can't be changed after the project is created",
          ),
        ],
      },
      {
        id: "enable-api",
        short: "Enable Gmail API",
        owner: "your-agent",
        effort: "none",
        title: "Enable the Gmail API",
        why: "Gmail scopes only appear on the Data access page once the API is enabled.",
        time: { activeMin: [1, 2], basis: "Estimate: one button in the console." },
        actions: [
          {
            do: "Open the Gmail API page in the API Library with the new project selected, and click Enable.",
            url: "https://console.cloud.google.com/apis/library/gmail.googleapis.com",
            expect: "The API's overview page with a “Disable API” button.",
          },
        ],
        agentTask: task(
          "In Google Cloud console, with project “{{appName}}” selected, open APIs & Services › Library › Gmail API and click Enable.",
        ),
        claims: [copy("s-setup-tool")],
      },
      {
        id: "branding",
        short: "Branding wizard",
        owner: "your-agent",
        effort: "low",
        title: "Configure the consent screen (Google Auth platform › Branding)",
        why: "Every OAuth app needs one; it is what users see when they connect.",
        ownerWhy: "Your agent fills the wizard; you agree to the Google API Services User Data Policy yourself.",
        time: { activeMin: [3, 8], basis: "Estimate: a short console wizard." },
        actions: [
          {
            do: "Open Google Auth platform › Branding and click Get started.",
            url: "https://console.cloud.google.com/auth/branding",
          },
          {
            do: "App information.",
            values: [
              { field: "App name", value: "{{appName}}" },
              { field: "User support email", value: "{{supportEmail}}" },
            ],
          },
          {
            do: "Audience: External for testers or the public; Internal only if you chose “My organisation only” with a Workspace account.",
          },
          { do: "Contact information.", values: [{ field: "Email addresses", value: "{{supportEmail}}" }] },
          {
            do: "Finish: read and agree to the Google API Services User Data Policy, then click Create.",
            expect: "The Overview page of Google Auth platform.",
          },
        ],
        agentTask: task(
          "In Google Cloud console for project “{{appName}}”, open Google Auth platform › Branding › Get started. App name: {{appName}}. User support email: {{supportEmail}}. Audience: External, unless I said the app is for my organisation only (then Internal). Contact email: {{supportEmail}}. Stop at the Finish step so I can read and accept the User Data Policy myself.",
        ),
        pitfalls: [
          {
            what: "The consent screen can't be deleted once created.",
            fix: "Placeholder values are fine during testing; fix them before publishing.",
            claimIds: ["s-consent-permanent"],
          },
        ],
        claims: [copy("s-consent-wizard"), copy("s-consent-permanent"), copy("s-consent-path")],
      },
      {
        id: "data-access",
        short: "Add scopes",
        owner: "your-agent",
        effort: "low",
        title: "Add your scopes (Google Auth platform › Data access)",
        why: "Requested scopes must be registered on the consent screen; the console labels each one's tier.",
        time: { activeMin: [2, 5], basis: "Estimate: adding a few scopes in the console." },
        actions: [
          {
            do: "Open Data access and click Add or remove scopes.",
            url: "https://console.cloud.google.com/auth/scopes",
          },
          {
            do: "Filter for each scope below, tick it, click Update, then Save.",
            values: [{ field: "Scopes", value: "{{scopes}}" }],
            expect: "Each scope listed under “Your sensitive scopes” or “Your restricted scopes”.",
          },
        ],
        media: [
          media(
            "gc5.png",
            "GC5",
            "Verification Center saying verification is not required",
            "While in Testing, the Verification Center says verification is not required, even with a restricted scope configured. It doesn't warn what publishing will need.",
          ),
        ],
        agentTask: task(
          "In Google Cloud console for project “{{appName}}”, open Google Auth platform › Data access › Add or remove scopes, add exactly these scopes: {{scopes}}. Click Update, then Save. Tell me which tier (sensitive or restricted) the console shows for each.",
        ),
        claims: [
          copy("s-test-no-verification"),
          claim(
            "testing-exempt",
            "Apps in testing are not reviewed; verification applies only once you publish.",
            "S",
            "VX",
            "Apps in development, testing or staging are not applicable for verification.",
          ),
        ],
      },
      {
        id: "test-users",
        short: "Test users",
        owner: "your-agent",
        effort: "low",
        when: EXTERNAL,
        title: "Add test users (Google Auth platform › Audience)",
        why: "While in Testing, only listed accounts can connect; everyone else gets a 403.",
        time: { activeMin: [2, 5], basis: "Estimate; the hands-on run hit the chip quirk." },
        actions: [
          { do: "Open Audience › Test users › Add users.", url: "https://console.cloud.google.com/auth/audience" },
          {
            do: "Type each tester's Google address and press Enter so it becomes a chip, then click Save.",
            expect: "The address appears in the Test users table.",
          },
        ],
        media: [
          media(
            "gc10.png",
            "GC10",
            "Add users dialog with the email chip",
            "Press Enter to turn the address into a chip before Save works.",
          ),
        ],
        agentTask: task(
          "In Google Cloud console for project “{{appName}}”, open Google Auth platform › Audience › Test users › Add users. Add these addresses one by one, pressing Enter after each so it becomes a chip, then Save: [tester emails].",
        ),
        pitfalls: [
          {
            what: "Save does nothing, or shows “Ineligible accounts not added”.",
            error: "Ineligible accounts not added",
            fix: "Press Enter after typing each address; reload the table to check whether it was actually added.",
            claimIds: ["s-test-chip"],
          },
          {
            what: "Test users count toward a 100-user cap for the app's lifetime; removing one doesn't free the slot.",
            fix: "Add only real testers.",
            claimIds: ["s-test-cap"],
          },
        ],
        claims: [copy("s-test-chip"), copy("s-test-cap"), copy("s-add-test-users")],
      },
      {
        id: "client",
        short: "Create client",
        owner: "your-agent",
        effort: "low",
        title: "Create the OAuth client (Google Auth platform › Clients)",
        why: "The client ID identifies your app on every request; the redirect URI is where Google sends users back.",
        time: { activeMin: [2, 5], basis: "Estimate: a short console form." },
        actions: [
          { do: "Open Clients and click Create client.", url: "https://console.cloud.google.com/auth/clients" },
          {
            do: "Fill the form.",
            values: [
              { field: "Application type", value: "Web application" },
              { field: "Name", value: "{{appName}} web" },
              { field: "Authorized redirect URIs", value: "{{redirectUri}}" },
            ],
          },
          {
            do: "Leave “Use this client for an AI-powered agent” unticked unless you use Google's MCP tools; Google advises a separate client for agent features.",
          },
          {
            do: "Click Create.",
            expect: "A dialog with the client ID and client secret. Hand over to yourself for the next step.",
          },
        ],
        media: [
          media(
            "gc2.png",
            "GC2",
            "Client form showing the AI-powered agent option and the propagation note",
            "The AI-powered agent option, and the note that settings take 5 minutes to a few hours to apply.",
          ),
        ],
        artifacts: ["config"],
        agentTask: task(
          "In Google Cloud console for project “{{appName}}”, open Google Auth platform › Clients › Create client. Application type: Web application. Name: {{appName}} web. Authorized redirect URIs: {{redirectUri}}. Leave the AI-powered agent box unticked. Click Create, then stop: I will copy the client secret myself.",
        ),
        pitfalls: [
          {
            what: "The redirect URI sent by your code differs from the registered one by scheme, case, port or a trailing slash.",
            error: "Error 400: redirect_uri_mismatch",
            fix: "Copy the URI from the config block into both the console and your code; wait a few minutes after saving.",
            claimIds: ["redirect-exact"],
          },
          {
            what: "A just-saved change doesn't work yet.",
            fix: "Settings can take 5 minutes to a few hours to apply; retry before changing anything else.",
            claimIds: ["propagation"],
          },
        ],
        claims: [
          claim(
            "redirect-exact",
            "The redirect URI must match a registered one exactly, including scheme, case and trailing slash.",
            "S",
            "WS",
            "Note that the http or https scheme, case, and trailing slash",
          ),
          claim(
            "propagation",
            "Client settings can take 5 minutes to a few hours to take effect.",
            "T",
            "HO",
            "Note: It may take 5 minutes to a few hours for settings to take effect",
            "gc2",
          ),
          copy("s-agent-option"),
        ],
      },
      {
        id: "secret",
        short: "Copy secret",
        owner: "you-only",
        effort: "none",
        title: "Copy the client ID and secret into your environment",
        why: "Your server needs both to exchange codes for tokens.",
        ownerWhy: "A secret should pass only from Google's dialog to your secret store, never through an agent's chat.",
        time: { activeMin: [1, 3], basis: "Estimate: copying two values into your environment." },
        actions: [
          {
            do: "From the creation dialog, copy the Client ID and Client secret into your secret store or a local .env file that is git-ignored.",
            values: [
              { field: "GOOGLE_CLIENT_ID", value: "…apps.googleusercontent.com" },
              { field: "GOOGLE_CLIENT_SECRET", value: "(from the dialog)" },
            ],
          },
          { do: "Download the JSON too, and store it the same way: the full secret may not be shown again." },
        ],
        pitfalls: [
          {
            what: "The secret was committed to a repository.",
            fix: "Add a new secret on the client, switch to it, then delete the old one.",
            claimIds: [],
          },
        ],
        claims: [],
      },
    ],
  },
  {
    id: "connect",
    kind: "core",
    title: "Connect your first account",
    summary:
      "The guide writes the code; you click Allow once. This proves the whole chain (consent, tokens, refresh, a real Gmail call) before you build features on it.",
    steps: [
      {
        id: "code",
        short: "Generate code",
        owner: "done-for-you",
        effort: "none",
        title: "Get the OAuth code for your stack",
        why: "Authorization URL, callback, code exchange, refresh and a first Gmail call: the same 80 lines every Gmail integration needs.",
        ownerWhy: "Generated from your inputs, with no packages to install.",
        time: { activeMin: [5, 10], basis: "Estimate: copy and set two environment variables." },
        actions: [
          {
            do: "Pick a language below and save the file. It uses your redirect URI and scopes from the inputs panel.",
          },
          {
            do: "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your shell, then run it.",
            expect: "“Open this URL to connect:” and a long accounts.google.com link.",
          },
        ],
        artifacts: ["code"],
        claims: [copy("s-code-exchange")],
      },
      {
        id: "consent",
        short: "Click Allow",
        owner: "you-only",
        effort: "low",
        title: "Open the link, pass the warning and click Allow",
        why: "Consent is a person granting access to their own mailbox; only they can do it.",
        ownerWhy: "Granting access to a mailbox is the account owner's decision.",
        time: { activeMin: [1, 3], basis: "Estimate: one consent screen." },
        actions: [
          { do: "Open the printed link and choose a Google account that is on your test-user list." },
          {
            do: "On “Google hasn't verified this app”, check the app name and click Continue (not the highlighted “Back to safety”).",
          },
          {
            do: "Review the permissions and click Allow.",
            expect: "Your callback page says “Connected”, and the terminal prints three numbered lines.",
          },
        ],
        media: [
          media(
            "gc11.png",
            "GC11",
            "Google hasn't verified this app warning with Continue and Back to safety buttons",
            "Even invited testers see this warning. The default button is “Back to safety”.",
          ),
        ],
        pitfalls: [
          {
            what: "The account is not a listed test user.",
            error: "Error 403: access_denied",
            fix: "Add it under Audience › Test users, or sign in with a listed account.",
            claimIds: ["s-see-unverified"],
            blocker: true,
          },
          {
            what: "The app is Internal and the account is outside your organisation.",
            error: "Error 403: org_internal",
            fix: "Use an account in the organisation, or switch the audience to External.",
            claimIds: [],
          },
          {
            what: "The redirect URI doesn't match.",
            error: "Error 400: redirect_uri_mismatch",
            fix: "See step “Create the OAuth client”.",
            claimIds: [],
          },
        ],
        claims: [
          copy("s-see-unverified"),
          claim(
            "unverified-screen",
            "Apps requesting sensitive or restricted scopes without completed verification may show an unverified-app screen before consent.",
            "S",
            "UNV",
            'The app or script might display an "unverified app" screen before it displays the consent screen.',
          ),
        ],
      },
      {
        id: "tokens",
        short: "Tokens + first call",
        owner: "done-for-you",
        effort: "none",
        title: "Tokens, a refresh and the first Gmail call",
        why: "Proves the refresh token works, which is what your agent will use when the user isn't around.",
        ownerWhy: "The generated code does it.",
        time: { activeMin: [0, 1], basis: "Estimate: the generated code runs in seconds." },
        actions: [
          {
            do: "The code exchanges the one-time code, refreshes once, then calls users.getProfile.",
            values: [{ field: "Request", value: "GET https://gmail.googleapis.com/gmail/v1/users/me/profile" }],
            expect: "“Refresh token received: true”, then “200 { messagesTotal: …, threadsTotal: … }”.",
          },
        ],
        pitfalls: [
          {
            what: "No refresh token in the response.",
            fix: "Google returns one only with access_type=offline and a consent screen; the generated code sends prompt=consent. Otherwise revoke the grant at myaccount.google.com/permissions and retry.",
            claimIds: [],
          },
          {
            what: "A week later, refresh fails: Testing-mode refresh tokens for Gmail scopes expire after 7 days.",
            error: "invalid_grant",
            fix: "Reconnect while testing; the expiry ends when the app is In production (or Internal).",
            claimIds: ["s-test-refresh-expiry"],
          },
        ],
        claims: [
          claim(
            "getprofile",
            "users.getProfile returns the mailbox address, message and thread counts, and accepts any Gmail read scope.",
            "S",
            "GP",
            "GET https://gmail.googleapis.com/gmail/v1/users/{userId}/profile",
          ),
          copy("s-test-refresh-expiry"),
        ],
      },
      {
        id: "pilots",
        short: "Brief pilots",
        owner: "you-only",
        effort: "low",
        when: EXTERNAL,
        title: "Brief pilot users before they connect",
        why: "Without a heads-up, testers stop at Google's warning.",
        ownerWhy: "Sent from you; the guide drafts it.",
        time: { activeMin: [5, 10], basis: "Estimate: sending the generated brief to each pilot user." },
        artifacts: ["pilot-brief"],
        claims: [copy("b-unverified-brief")],
      },
    ],
  },
  {
    id: "launch",
    kind: "launch",
    title: "Go live",
    summary:
      "Depends on your answers. Internal: one click. Public with non-sensitive scopes: publish. Public with sensitive or restricted Gmail scopes: Google's verification, and for restricted scopes a security assessment, which is where almost all the calendar time goes.",
    steps: [
      {
        id: "internal",
        short: "Make internal",
        owner: "you-only",
        ownerWhy: "It changes who can sign in to your app.",
        effort: "none",
        when: { audience: ["internal"] },
        title: "Make the app Internal",
        why: "Internal apps skip review entirely, for every Gmail scope.",
        time: { activeMin: [1, 2], basis: "Estimate: one switch in the console." },
        actions: [
          {
            do: "Open Audience and click Make internal, then Confirm.",
            url: "https://console.cloud.google.com/auth/audience",
            expect: "User type: Internal.",
          },
        ],
        claims: [copy("s-see-internal")],
      },
      {
        id: "branding-complete",
        short: "Finish branding",
        owner: "your-agent",
        effort: "low",
        when: PUBLIC,
        title: "Complete Branding: homepage, privacy policy, authorized domain",
        why: "Publish stays disabled until these are filled; they are also what brand review checks.",
        time: { activeMin: [3, 10], basis: "Estimate: three fields, once your homepage and privacy policy are live." },
        actions: [
          {
            do: "Open Branding and fill App domain and Authorized domains.",
            url: "https://console.cloud.google.com/auth/branding",
            values: [
              { field: "Application home page", value: "{{homepage}}" },
              { field: "Application privacy policy link", value: "{{privacyUrl}}" },
              { field: "Authorized domains", value: "{{domain}}" },
            ],
          },
          {
            do: "Upload a logo only if you want it shown: a logo triggers brand verification even for non-sensitive apps.",
          },
          { do: "Click Save." },
        ],
        media: [
          media(
            "gc6.png",
            "GC6",
            "Audience page with Publish app disabled",
            "Publish app is disabled until home page, privacy policy and authorized domains are set.",
          ),
        ],
        agentTask: task(
          "In Google Cloud console for project “{{appName}}”, open Google Auth platform › Branding. Set Application home page to {{homepage}}, privacy policy link to {{privacyUrl}}, and add {{domain}} under Authorized domains. Save, and tell me whether any field shows an error.",
        ),
        pitfalls: [
          {
            what: "App name, logo and homepage don't match each other.",
            fix: "Use the same app name everywhere; make the homepage clearly about this app.",
            claimIds: ["s-brand-mismatch"],
            blocker: true,
          },
        ],
        claims: [copy("s-publish-disabled"), copy("s-brand-mismatch")],
      },
      {
        id: "publish",
        short: "Publish",
        owner: "you-only",
        effort: "none",
        when: PUBLIC,
        title: "Publish the app (Audience › Publish app)",
        why: "Moves the app from Testing to In production: anyone can connect, and the 7-day token expiry ends.",
        ownerWhy: "It changes who can sign in to your app.",
        time: { activeMin: [1, 2], basis: "Estimate: one button and a confirmation." },
        actions: [
          {
            do: "Open Audience, click Publish app and confirm.",
            url: "https://console.cloud.google.com/auth/audience",
            expect:
              "Publishing status: In production. With sensitive or restricted scopes, the Verification Center now asks you to prepare for verification.",
          },
        ],
        pitfalls: [
          {
            what: "Until verification completes, users see the unverified warning and restricted scopes stay blocked for anyone outside your test users.",
            fix: "Keep real users on the test list until approval; submit verification straight after publishing.",
            claimIds: ["s-prod-unverified-block"],
            blocker: true,
          },
        ],
        claims: [copy("s-prod-unverified-block"), copy("s-unverified-limit")],
      },
      {
        id: "submit",
        short: "Submit verification",
        owner: "you-only",
        effort: "high",
        when: REVIEWED,
        title: "Prepare and submit verification",
        why: "Google reviews why you need each scope and watches you use it.",
        ownerWhy: "Submitting attests to facts about your app in your name. Your agent can pre-fill; you submit.",
        time: {
          activeMin: [120, 360],
          basis: "Estimate: justifications, recording and editing the video, and the form.",
        },
        actions: [
          { do: "Record the demo video with the shot list below; upload it as an unlisted video." },
          {
            do: "Open Verification Center and start verification.",
            url: "https://console.cloud.google.com/auth/verification",
          },
          {
            do: "Paste a justification per scope (generated below) and the video link. Answer every question; leave nothing to “see video”.",
          },
          {
            do: "Submit.",
            expect: "Status: “Verification in progress”. Watch the owners' and editors' inboxes from now on.",
          },
        ],
        artifacts: ["justification", "video-script"],
        pitfalls: [
          {
            what: "Demo video doesn't show each scope in use, or the consent screen in full.",
            fix: "Follow the shot list: consent screen with the URL bar, then one feature per scope.",
            claimIds: ["video-flow", "s-chk-video"],
            blocker: true,
          },
          {
            what: "Justification says what the app does, not why a narrower scope won't work.",
            fix: "Use the generated justification, which names the narrower scopes and why they don't fit.",
            claimIds: ["justify"],
            blocker: true,
          },
        ],
        claims: [
          claim(
            "justify",
            "Each requested scope needs a detailed justification.",
            "S",
            "VR",
            "You must provide a detailed justification for your requested scope(s).",
          ),
          claim(
            "video-flow",
            "The demo video must show the app's end-to-end flow, including the OAuth grant.",
            "S",
            "VR",
            "Must show the end-to-end flow of your app including the OAuth grant process.",
          ),
          copy("s-chk-video"),
          copy("s-verif-tiers"),
        ],
      },
      {
        id: "review",
        short: "Google review",
        owner: "provider",
        effort: "low",
        when: REVIEWED,
        title: "Wait for Google's review and answer reviewer emails",
        why: "Most of the calendar time. Fast, complete answers are the only lever you have.",
        ownerWhy: "Google reviews; you answer emails, drafted below.",
        time: {
          activeMin: [30, 120],
          waitDays: [5, 42],
          basis: "Google: up to 10 days for sensitive scopes; developers report 2–4 weeks and sometimes 6+ weeks.",
        },
        actions: [
          { do: "Reply on the same thread within a day or two; change only what the reviewer asked about." },
          { do: "Don't change the homepage URL, app name or scopes while in review." },
        ],
        artifacts: ["reviewer-reply"],
        pitfalls: [
          {
            what: "Changing the homepage during review restarted it for one developer.",
            fix: "Freeze branding until approval.",
            claimIds: ["s-wait-stuck"],
          },
          {
            what: "No email for weeks.",
            fix: "Check spam and every owner's and editor's inbox; check the Verification Center status.",
            claimIds: ["s-resubmit-silence"],
          },
        ],
        claims: [copy("s-wait-estimate"), copy("s-wait-stuck"), copy("s-resubmit-silence")],
      },
      {
        id: "casa",
        short: "Security assessment",
        owner: "provider",
        effort: "high",
        when: { audience: ["public"], rating: ["restricted"] },
        title: "Pass the security assessment (restricted scopes)",
        why: "Required for restricted Gmail scopes when data is stored on or passes through your servers.",
        ownerWhy: "An authorized lab assesses; you fix findings and pay the lab.",
        time: {
          activeMin: [480, 2400],
          waitDays: [28, 56],
          basis: "Vendors report 4–8 weeks; effort depends on findings.",
        },
        actions: [
          { do: "Start when Google's Trust and Safety team asks; send the lab the scope list and architecture." },
          { do: "Fix findings, get the Letter of Validation, and send it to Google as instructed." },
        ],
        claims: [copy("s-chk-sec"), copy("v-public-cost")],
      },
    ],
  },
  {
    id: "operate",
    kind: "ongoing",
    title: "Run it in production",
    summary: "What keeps connections working after launch: customer admins, token lifecycle, yearly re-verification.",
    steps: [
      {
        id: "admins",
        short: "Customer admins",
        owner: "customer-admin",
        effort: "low",
        when: { audience: ["public"] },
        title: "Help customers' Workspace admins allow your app",
        why: "A Workspace admin can block apps that aren't trusted, and their users then can't connect.",
        ownerWhy: "Only the customer's admin can change their organisation's settings; you send them the note.",
        time: { activeMin: [5, 15], waitDays: [0, 5], basis: "Estimate per customer; depends on their admin." },
        actions: [{ do: "When a user reports admin_policy_enforced, forward the generated note to their admin." }],
        artifacts: ["admin-note"],
        pitfalls: [
          {
            what: "The admin restricted Gmail access for untrusted apps.",
            error: "admin_policy_enforced",
            fix: "The admin trusts your client ID in API controls.",
            claimIds: ["s-admin-restrict"],
            blocker: true,
          },
        ],
        claims: [
          copy("s-admin-restrict"),
          claim(
            "admin-revoke",
            "When an admin restricts a service, untrusted apps stop working and their tokens are revoked.",
            "S",
            "ADM",
            "any previously installed apps that you haven't trusted stop working, and tokens are revoked.",
          ),
        ],
      },
      {
        id: "token-hygiene",
        short: "Token upkeep",
        owner: "done-for-you",
        effort: "medium",
        title: "Store, refresh and lose tokens gracefully",
        why: "Refresh tokens stop working for reasons outside your control; your agent must notice and ask the user to reconnect.",
        ownerWhy: "Patterns below; your coding agent wires them in.",
        time: { activeMin: [60, 180], basis: "Estimate: encrypted storage and a reconnect flow." },
        actions: [
          { do: "Store refresh tokens encrypted at rest, in a store not reachable from the internet." },
          { do: "On invalid_grant, mark the connection broken and ask the user to reconnect; don't retry in a loop." },
          {
            do: "Don't create a new refresh token on every sign-in: Google keeps 100 per account per client and silently drops the oldest.",
          },
        ],
        claims: [
          claim(
            "store-tokens",
            "Store tokens securely at rest and never in plain text.",
            "S",
            "BP",
            "Store tokens securely at rest and never transmit them in plain text.",
          ),
          claim(
            "token-cap",
            "Each Google account can hold 100 refresh tokens per client; a new one silently invalidates the oldest.",
            "S",
            "O2",
            "creating a new refresh token automatically invalidates the oldest refresh token without warning.",
          ),
          copy("s-token-expiry"),
        ],
      },
      {
        id: "reverify",
        short: "Yearly re-verify",
        owner: "you-only",
        effort: "medium",
        when: { audience: ["public"], rating: ["restricted"] },
        title: "Re-verify every year (restricted scopes)",
        why: "Restricted-scope apps must be re-verified and re-assessed annually.",
        ownerWhy: "Same submission and assessment as the first time.",
        time: { activeMin: [120, 480], waitDays: [14, 56], basis: "Estimate: a repeat of submission and assessment." },
        actions: [
          { do: "Put the renewal date in a shared calendar with two months' notice; budget the assessor again." },
        ],
        claims: [copy("s-reverify")],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Hands-on session, 2026-12-06 (docs/evidence/hands-on/google-lab.md, LG1–LG13):
// measured times, screenshots and GIFs, tested claims, and corrections.
// ---------------------------------------------------------------------------
const step = (id) => {
  const s = phases.flatMap((p) => p.steps).find((x) => x.id === id);
  if (!s) throw new Error(`no step ${id}`);
  for (const k of ["actions", "media", "pitfalls", "claims"]) s[k] ??= [];
  return s;
};
const lab = (id, text, quote, anchor) => claim(id, text, "T", "LAB", quote, anchor);
const measured = (lo, hi, note) => ({
  activeMin: [lo, hi],
  basis: `Measured in the hands-on run with an agent driving: ${note}.`,
});

{
  const s = step("project");
  s.time = measured(1, 2, "53 s (LG1)");
  s.media = [
    media(
      "lg-project-create.gif",
      "LG1",
      "Recording: naming the project and clicking Create",
      "Naming the project and creating it. The ID follows the name and can't be changed later.",
    ),
    media(
      "lg-project-select.png",
      "LG2",
      "Notifications panel with Select Project for the new project",
      "After Create, the console showed a different project. Use “Select Project” in the notification.",
    ),
  ];
  s.actions.push({
    do: "After Create, check the project picker at the top shows {{appName}}. If it shows another project, open the notifications bell and click “Select Project”.",
    expect: "The picker shows {{appName}}.",
  });
  s.pitfalls.push({
    what: "After Create, the console opened a different existing project, so the next steps land in the wrong project.",
    fix: "Switch with “Select Project” in the notification; every console link in this guide works for whichever project is selected.",
    claimIds: ["lab-wrong-project"],
  });
  s.claims.push(
    lab(
      "lab-project-id",
      "Typing the project name set the project ID from it, with a numeric suffix, marked as permanent.",
      "It cannot be changed later",
      "lg1",
    ),
  );
  s.claims.push(
    lab(
      "lab-wrong-project",
      "After creating the project, the console switched to a different existing project; the new one was reachable from the notification's Select Project.",
      "Select Project",
      "lg2",
    ),
  );
}
{
  const s = step("enable-api");
  s.time = measured(1, 1, "57 s, of which about 15 s waiting (LG3)");
  s.media = [
    media(
      "lg-enable-api.gif",
      "LG3",
      "Recording: enabling the Gmail API",
      "Enable, about 15 seconds, then the API's service page.",
    ),
    media(
      "lg-enable-done.png",
      "LG3",
      "Gmail API service page showing Status Enabled",
      "Done when the page shows Status: Enabled and a Disable API button.",
    ),
  ];
  s.claims.push(
    lab(
      "lab-enable",
      "Enabling the Gmail API took about 15 seconds and ended on its service page with Status Enabled.",
      "Status",
      "lg3",
    ),
  );
}
{
  const s = step("branding");
  s.time = measured(2, 4, "86 s for the wizard plus about a minute for the policy step (LG4–LG6)");
  s.actions = [
    {
      do: "Open Google Auth platform › Branding and click Get started.",
      url: "https://console.cloud.google.com/auth/branding",
    },
    {
      do: "App information: type the app name; for User support email pick your Google account (or a Google Group you manage) from the dropdown.",
      values: [{ field: "App name", value: "{{appName}}" }],
      expect:
        "A plain address like {{supportEmail}} can't be typed here; make it a Google Group if you want a shared inbox.",
    },
    {
      do: "Audience: External for testers or the public. Internal works only with a Workspace account; for a personal account it looks selectable but is disabled.",
    },
    {
      do: "Contact information: type the address and press Enter so it becomes a chip.",
      values: [{ field: "Email addresses", value: "{{supportEmail}}" }],
    },
    {
      do: "Finish: tick “I agree to the Google API Services: User Data Policy”, click Continue, then Create.",
      expect: "“OAuth configuration created!” and the Overview page.",
    },
  ];
  s.agentTask = task(
    "In Google Cloud console for project “{{appName}}”, open Google Auth platform › Branding › Get started. App name: {{appName}}. User support email: pick my Google account from the dropdown. Audience: External, unless I said the app is for my organisation only (then Internal). Contact email: {{supportEmail}}, then press Enter. Stop at the Finish step so I can read and accept the User Data Policy myself.",
  );
  s.media = [
    media(
      "lg-support-email.png",
      "LG4",
      "User support email dropdown listing only the account and Google Groups",
      "The support email is a dropdown: your account or a Google Group you manage. (Address replaced.)",
    ),
    media(
      "lg-audience.png",
      "LG5",
      "Audience step with Internal and External",
      "For a personal account, Internal is disabled although it looks selectable.",
    ),
    media(
      "lg-finish-policy.png",
      "LG6",
      "Finish step with the User Data Policy checkbox",
      "Finish needs you to agree to the User Data Policy.",
    ),
  ];
  s.pitfalls.push({
    what: "You want users to see a shared support address, but the field only offers your own account.",
    fix: "Create a Google Group (for example support@ on your Workspace domain) and pick it; you can change it later under Branding.",
    claimIds: ["lab-support-email"],
  });
  s.claims.push(
    lab(
      "lab-support-email",
      "The user support email is chosen from a dropdown of the signed-in account and Google Groups the user manages; it can't be typed.",
      "Google Groups managed by you",
      "lg4",
    ),
  );
  s.claims.push(
    lab(
      "lab-internal-disabled",
      "For a personal account, the wizard's Internal option is disabled though it looks selectable.",
      "Internal",
      "lg5",
    ),
  );
  s.claims.push(
    lab(
      "lab-policy",
      "The wizard's Finish step requires agreeing to the Google API Services User Data Policy.",
      "I agree to the Google API Services: User Data Policy",
      "lg6",
    ),
  );
}
{
  const s = step("data-access");
  s.time = measured(1, 2, "71 s (LG7)");
  s.actions = [
    { do: "Open Data access and click Add or remove scopes.", url: "https://console.cloud.google.com/auth/scopes" },
    {
      do: "In the panel, type each scope in Filter, tick it, then click Update.",
      values: [{ field: "Scopes", value: "{{scopes}}" }],
    },
    {
      do: "Back on the page, scroll down and click Save. Update alone doesn't save.",
      expect: "Each scope listed under “Your sensitive scopes” or “Your restricted scopes”, and Save greyed out.",
    },
  ];
  s.media = [
    media(
      "lg-scopes.gif",
      "LG7",
      "Recording: filtering, ticking and saving gmail.readonly",
      "Filter, tick, Update, then Save.",
    ),
    media(
      "lg-scopes-saved.png",
      "LG7",
      "Data Access page listing gmail.readonly under restricted scopes",
      "gmail.readonly lands under “Your restricted scopes”.",
    ),
    ...s.media,
  ];
  s.agentTask = task(
    "In Google Cloud console for project “{{appName}}”, open Google Auth platform › Data access › Add or remove scopes, add exactly these scopes: {{scopes}}. Click Update, then click Save at the bottom of the page. Tell me which tier (sensitive or restricted) the console shows for each.",
  );
  s.pitfalls.push({
    what: "The scopes vanish after you leave the page.",
    fix: "Click Save at the bottom of Data access after Update.",
    claimIds: ["lab-two-saves"],
  });
  s.claims.push(
    lab(
      "lab-two-saves",
      "Adding a scope takes Update in the panel and then a separate Save on the page; gmail.readonly was listed as restricted.",
      "Your restricted scopes",
      "lg7",
    ),
  );
}
{
  const s = step("test-users");
  s.time = measured(1, 1, "47 s (LG8)");
  s.actions = [
    {
      do: "Open Audience, scroll to Test users and click Add users.",
      url: "https://console.cloud.google.com/auth/audience",
    },
    { do: "Type each tester's Google address and press Enter so it becomes a chip, then click Save once." },
    {
      do: "The panel may stay open after a successful Save: close it and check the table.",
      expect: "The address listed under User information; the counter shows the users against the 100-user cap.",
    },
  ];
  s.media = [
    media(
      "lg-test-cap.png",
      "LG8",
      "Audience page with the 100 user cap counter and the Add users button",
      "The user cap counter and Add users.",
    ),
    media(
      "lg-test-ineligible.png",
      "LG8",
      "Ineligible accounts not added dialog while the table lists the user",
      "A second Save says “Ineligible accounts not added”, but the first one worked. (Addresses replaced.)",
    ),
  ];
  s.pitfalls = [
    {
      what: "After Save, the panel stays open; saving again shows an error for an address that was in fact added.",
      error: "Ineligible accounts not added",
      fix: "Save once, close the panel and check the Test users table.",
      claimIds: ["lab-test-save"],
    },
    {
      what: "Test users count toward a 100-user cap for the app's lifetime; removing one doesn't free the slot.",
      fix: "Add only real testers.",
      claimIds: ["s-test-cap"],
    },
  ];
  s.claims.push(
    lab(
      "lab-test-save",
      "The first Save added the test user but left the panel open; a second Save reported 'Ineligible accounts not added' for the listed user.",
      "Ineligible accounts not added",
      "lg8",
    ),
  );
}
{
  const s = step("client");
  s.time = measured(1, 2, "about a minute (LG9)");
  s.actions.splice(2, 0, {
    do: "Note: the domains of your redirect URIs are added to Branding › Authorized domains automatically.",
  });
  s.media = [
    media(
      "lg-client.gif",
      "LG9",
      "Recording: creating the Web application client with the redirect URI",
      "Type, name, redirect URI, Create.",
    ),
    media(
      "lg-client-form.png",
      "LG9",
      "Client form with the localhost redirect URI",
      "The redirect URI exactly as your code sends it.",
    ),
    ...s.media,
  ];
  s.agentTask = task(
    "In Google Cloud console for project “{{appName}}”, open Google Auth platform › Clients › Create client. Application type: Web application. Name: {{appName}} web. Authorized redirect URIs: {{redirectUri}}. Leave the AI-powered agent box unticked. Click Create, then stop without reading the dialog that opens: its buttons contain the client secret, which I will copy myself.",
  );
  s.pitfalls.push({
    what: "A browser agent reads the “OAuth client created” dialog: its copy buttons' labels contain the client ID and secret.",
    fix: "Tell your agent to stop at Create, as the task above does; copy the secret yourself.",
    claimIds: ["lab-secret-dialog"],
  });
  s.claims.push(
    lab(
      "lab-secret-dialog",
      "The client-created dialog has copy buttons whose accessible names include the client ID and secret, plus Download JSON.",
      "OAuth client created",
      "lg9",
    ),
  );
}
{
  const s = step("secret");
  s.time = measured(1, 3, "about 3 minutes including opening an editor");
  s.actions = [
    {
      do: "In the “OAuth client created” dialog, use the copy buttons for Client ID and Client secret, and paste them into your secret store or a git-ignored .env file.",
      values: [
        { field: "GOOGLE_CLIENT_ID", value: "…apps.googleusercontent.com" },
        { field: "GOOGLE_CLIENT_SECRET", value: "(from the dialog)" },
      ],
    },
    { do: "Click Download JSON too and keep it with the same care." },
    { do: "Click OK." },
  ];
}
{
  const s = step("code");
  s.claims.push(
    lab(
      "lab-pkce",
      "Google accepted PKCE (code_verifier) together with the client secret on a Web application client.",
      "code_verifier",
      "lg11",
    ),
  );
}
{
  const s = step("consent");
  s.time = measured(1, 3, "about a minute of clicks (LG10)");
  s.actions = [
    {
      do: "Open the printed link. The account chooser names your app: “to continue to {{appName}}”. Choose an account on your test-user list.",
    },
    { do: "On “Google hasn't verified this app”, click Continue (not the highlighted “Back to safety”)." },
    {
      do: "On the permissions screen, scroll down: Allow is below the fold. Click Allow.",
      expect: "Your callback page says “Connected”, and the terminal prints three numbered lines.",
    },
  ];
  s.media = [
    media(
      "lg-chooser.png",
      "LG10",
      "Account chooser saying to continue to Inbox Pilot",
      "With your own redirect URI, users see your app's name.",
    ),
    media(
      "lg-unverified.png",
      "LG10",
      "Google hasn't verified this app warning",
      "Testers see this until verification. Continue is the less prominent button.",
    ),
    media(
      "lg-consent.png",
      "LG10",
      "Consent screen listing View your email messages and settings",
      "The permissions screen. Without policy links in Branding, Google says so to the user. (Address replaced.)",
    ),
  ];
  const mm = s.pitfalls.find((p) => p.error === "Error 400: redirect_uri_mismatch");
  mm.fix =
    "Click “error details” on Google's page: it shows the redirect_uri it received. Make it match the console exactly.";
  mm.claimIds = ["lab-mismatch"];
  s.claims.push(
    lab(
      "lab-consent",
      "The consent flow showed the app's name in the account chooser, the unverified-app warning, and a note about missing privacy policy links; Allow was below the fold.",
      "Learn why you're not seeing links to Inbox Pilot's Privacy Policy or Terms of Service",
      "lg10",
    ),
  );
  s.claims.push(
    lab(
      "lab-mismatch",
      "redirect_uri_mismatch shows 'Access blocked: This app's request is invalid'; its error details show the redirect_uri Google received.",
      "Request details: redirect_uri=http://localhost:8787/callback",
      "lg12",
    ),
  );
  s.media.push(
    media(
      "lg-mismatch-details.png",
      "LG12",
      "Error 400 redirect_uri_mismatch details dialog",
      "If you hit redirect_uri_mismatch, “error details” shows the URI Google received.",
    ),
  );
}
{
  const s = step("tokens");
  s.claims.push(
    lab(
      "lab-end-to-end",
      "The generated TypeScript, Python and curl code each completed the code exchange with a refresh token, a refresh (3599 s access token) and users.getProfile with HTTP 200.",
      "Called `users.getProfile`, which returned HTTP 200",
      "lg11",
    ),
  );
  s.media = [
    media(
      "lg-connected.png",
      "LG11",
      "Callback page saying Connected",
      "The callback page when it worked; the terminal shows the three results.",
    ),
  ];
  s.pitfalls.push({
    what: "With the curl version, the browser shows “This site can't be reached” after Allow.",
    fix: "Expected: nothing listens on the redirect URI. Copy the code parameter from the address bar.",
    claimIds: ["lab-curl-code"],
  });
  s.claims.push(
    lab(
      "lab-curl-code",
      "With no server on the redirect URI, the code had to be copied from the browser's address bar.",
      "This site can't be reached",
      "lg13",
    ),
  );
}

const guide = {
  schemaVersion: "lab-2",
  slug: "gmail",
  product: "Gmail",
  provider: "Google",
  lastReviewed: D,
  headline: "Let your users connect their Gmail to your app",
  tagline:
    "Set up your own Google OAuth app, make your first Gmail API call, and get the app approved if you launch publicly.",
  intro:
    "You need a Google account, and a domain you control if you launch publicly. Answer the three questions below and the page keeps only the steps you need, each with what to click, what you should see, and the fix if you don't.",
  prerequisites: [
    {
      id: "google-account",
      need: "A Google account to own the project",
      why: "Review emails go to project owners and editors.",
      stepId: "account",
    },
    {
      id: "workspace",
      need: "A Google Workspace organisation",
      why: "The Internal user type exists only inside one.",
      when: { audience: ["internal"] },
      stepId: "account",
    },
    {
      id: "test-accounts",
      need: "The Google addresses of your testers (up to 100)",
      why: "Only listed accounts can connect while in Testing.",
      when: { audience: ["testing", "public"] },
      stepId: "test-users",
    },
    {
      id: "server",
      need: "A server URL for the OAuth callback (localhost is fine to start)",
      why: "Google redirects users there with the code.",
      stepId: "client",
    },
    {
      id: "domain",
      need: "A domain you control, with DNS access",
      why: "Homepage, privacy policy and authorized domain must be on it, verified in Search Console.",
      when: { audience: ["public"] },
      stepId: "domain",
    },
    {
      id: "pages",
      need: "A public homepage and a privacy policy that covers Google user data",
      why: "Brand review checks both before scopes.",
      when: { audience: ["public"] },
      stepId: "homepage",
    },
    {
      id: "demo",
      need: "A working build of the feature that uses each scope",
      why: "The demo video must show each scope in use.",
      when: { audience: ["public"], rating: ["sensitive", "restricted"] },
      stepId: "submit",
    },
    {
      id: "budget",
      need: "Budget and weeks for a security assessor",
      why: "Restricted scopes need a yearly third-party assessment; Google charges nothing, the lab does.",
      when: { audience: ["public"], rating: ["restricted"] },
      stepId: "assessor",
    },
  ],
  testedHandsOn: true,
  questions: [
    {
      id: "account",
      label: "Whose Google account will own the app?",
      kind: "single",
      options: [
        { value: "personal", label: "Personal Google account" },
        { value: "workspace", label: "Google Workspace account" },
      ],
      default: ["personal"],
    },
    {
      id: "audience",
      label: "Who will connect?",
      kind: "single",
      options: [
        { value: "testing", label: "Testers only (up to 100)" },
        { value: "internal", label: "My organisation only" },
        { value: "public", label: "Anyone (public launch)" },
      ],
      default: ["public"],
    },
    {
      id: "scopes",
      label: "What does your agent need to do with Gmail?",
      hint: "Each choice is an OAuth scope your app asks for. Pick the fewest you need: Google's rating of them decides the review.",
      link: { label: "All Gmail scopes", url: "https://developers.google.com/workspace/gmail/api/auth/scopes" },
      kind: "multi",
      options: [
        ["gmail.labels", "Manage labels", "non-sensitive", "creates and edits labels, without reading mail"],
        ["gmail.send", "Send email", "sensitive", "sends mail as the user, without reading the mailbox"],
        ["gmail.readonly", "Read email", "restricted", "reads messages and settings"],
        ["gmail.compose", "Drafts and send", "restricted", "creates drafts and sends them"],
        ["gmail.modify", "Read, label, archive", "restricted", "reads, labels, archives and trashes messages"],
      ].map(([s, label, rating, use]) => ({
        value: `https://www.googleapis.com/auth/${s}`,
        label,
        detail: s,
        rating,
        use,
        claimId: "s-scope-tiers",
      })),
      default: ["https://www.googleapis.com/auth/gmail.readonly"],
    },
  ],
  rating: {
    question: "scopes",
    label: "Google rates this access as",
    levels: [
      { value: "non-sensitive", means: "No scope review.", tone: "low" },
      { value: "sensitive", means: "Public launch needs Google's verification.", tone: "medium" },
      {
        value: "restricted",
        means: "Public launch needs verification and a yearly third-party security assessment.",
        tone: "high",
      },
    ],
    outside: { when: { audience: ["public"] }, text: "It doesn't apply to your audience." },
  },
  invalid: [
    {
      when: { account: ["personal"], audience: ["internal"] },
      reason: "Internal apps need a Google Workspace organisation; a personal account can't make the app internal.",
    },
  ],
  launch: {
    noneWhen: { audience: ["testing"] },
    none: { value: "No review", note: "testers only: Google doesn't review the app" },
    as: { question: "audience", labels: { public: "publicly", internal: "to your organisation" } },
  },
  fields: [
    { id: "appName", label: "App name", default: "Acme Agent" },
    { id: "domain", label: "Your domain", default: "acme-agent.example", placeholder: "example.com" },
    { id: "supportEmail", label: "Support email", default: "support@acme-agent.example" },
    {
      id: "redirectUri",
      label: "Redirect URI (where Google sends users back to your app)",
      default: "http://localhost:8787/oauth/callback",
    },
    {
      id: "purpose",
      label: "What your agent does with Gmail (one sentence, after the app name)",
      default: "reads the user's recent email to summarise it and suggest replies",
      wide: true,
    },
  ],
  oauth: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    revoke: "https://oauth2.googleapis.com/revoke",
    envPrefix: "GOOGLE",
    filename: "gmail-oauth",
    scopePrefix: "https://www.googleapis.com/auth/",
    authParams: [
      { key: "access_type", value: "offline", comment: "ask for a refresh token", curl: true },
      { key: "prompt", value: "consent", comment: "a refresh token comes only with a consent screen", curl: true },
      { key: "include_granted_scopes", value: "true" },
    ],
    firstCall: {
      method: "GET",
      url: "https://gmail.googleapis.com/gmail/v1/users/me/profile",
      label: "Gmail users.getProfile",
      fields: ["messagesTotal", "threadsTotal"],
    },
  },
  drafts: DRAFTS,
  phases,
};

// Where each step happens, and where to ask Google (checked on Google's pages, 2026-12-07).
markNotTried(phases, {
  publish: "We never submit apps for review, so this comes from Google's docs and developer reports.",
  submit: "We never submit apps for review, so this comes from Google's docs and developer reports.",
  review: "We never submit apps for review, so this comes from Google's docs and developer reports.",
  casa: "We never submit apps for review, so this comes from Google's docs and developer reports.",
  reverify: "We never submit apps for review, so this comes from Google's docs and developer reports.",
  homepage: "Not done in our run; this comes from Google's docs and developer reports.",
  domain: "Not done in our run; this comes from Google's docs and developer reports.",
  assessor: "Not done in our run; this comes from Google's docs and developer reports.",
  internal: "Not done in our run; this comes from Google's docs and developer reports.",
  admins: "Not done in our run; this comes from Google's docs and developer reports.",
});
addLinks(phases, {
  secret: [{ label: "Open Google Auth platform › Clients", url: "https://console.cloud.google.com/auth/clients" }],
  review: [{ label: "Open the Verification Center", url: "https://console.cloud.google.com/auth/verification" }],
});
guide.contact = {
  note: "Google's OAuth review team writes only by email, to the Google Cloud project's owners and editors, and you answer by replying. Keep those contacts current before you submit. For questions outside a review:",
  channels: [
    {
      label: "Verification Center",
      url: "https://console.cloud.google.com/auth/verification",
      use: "Your app's verification status and what Google still needs from you.",
    },
    {
      label: "OAuth App Verification Help Center",
      url: "https://support.google.com/cloud/answer/13463073",
      use: "Google's answers on verification, the security assessment and re-verification, with an FAQ.",
    },
    {
      label: "Google Developer forum",
      url: "https://discuss.google.dev",
      use: "Other developers' threads about verification, including reviews that stalled.",
    },
    {
      label: "Google Cloud Support",
      url: "https://cloud.google.com/support/",
      use: "Google's support plans, for account and project problems.",
    },
  ],
};

if (/composio/i.test(JSON.stringify(guide))) throw new Error("Composio content found");
writeFileSync("data/lab/gmail.json", JSON.stringify(guide, null, 2) + "\n");
console.log(
  "wrote data/lab/gmail.json:",
  phases.reduce((n, p) => n + p.steps.length, 0),
  "steps,",
  used.size,
  "claims",
);
