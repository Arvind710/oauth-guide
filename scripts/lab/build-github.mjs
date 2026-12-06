// Builds data/lab/github.json: the GitHub timeline guide.
// Desk draft from the reviewed library guide (data/library/github.json, claims copied by ID,
// Composio excluded); the hands-on session adds measured times, screenshots and tested claims.
// Run: node scripts/lab/build-github.mjs
import { builder, media, task } from "./lib.mjs";

const D = "2026-12-06";
const { copy, claim, stepIn, write } = builder("github", D, {
  LAB: [
    "https://github.com/Arvind710/oauth-path/blob/main/docs/evidence/hands-on/github-lab.md",
    "Hands-on log: GitHub end to end",
  ],
});

const ORGS = { orgs: ["org"] };

const DRAFTS = [
  {
    key: "config",
    lang: "text",
    title: "Values to paste into the registration form",
    use: "Each line is a form field and the exact value to enter. Everything here is public: users see it on the authorize screen.",
    body: [
      "Register a new OAuth application",
      "  Application name: {{appName}}",
      "  Homepage URL: https://{{domain}}",
      "  Application description: {{appName}} {{purpose}}.",
      "  Authorization callback URL: {{redirectUri}}",
      "  Enable Device Flow: leave unticked (not needed for a web app)",
      "After registering",
      "  Expire user access tokens: leave ticked (your code refreshes tokens)",
      "Scopes your code requests: {{scopeShortList}}",
    ].join("\n"),
  },
  {
    key: "admin-note",
    lang: "text",
    title: "Note to an organisation owner",
    use: "Forward to a customer whose members see “organization has enabled OAuth App access restrictions”.",
    body: `Subject: Approve {{appName}} for your GitHub organisation

Hi,

Some of your members want to use {{appName}} with your organisation's repositories. Your organisation restricts OAuth apps, so it needs an owner's approval:

1. Open your organisation's Settings › Third-party Access › OAuth app policy.
2. Find {{appName}} in the pending requests (a member's request notifies owners).
3. Click Review, then Grant access.

What {{appName}} asks for: {{scopeShortList}}. It {{purpose}}. More about us: https://{{domain}}.

Thank you.`,
  },
];

const phases = [
  {
    id: "decide",
    kind: "core",
    title: "Decide what you need",
    summary:
      "Three choices before you register anything: the kind of app, who owns it, and the scopes. GitHub doesn't review OAuth apps, so these decide what your users see and what organisations must approve.",
    steps: [
      {
        id: "need-app",
        short: "OAuth app?",
        owner: "you-only",
        effort: "low",
        title: "Confirm an OAuth app is the right kind",
        why: "GitHub has two kinds of app. An OAuth app acts as the user with the scopes they grant; a GitHub App has fine-grained permissions and short-lived tokens. This guide covers OAuth apps.",
        ownerWhy: "A product decision.",
        time: { activeMin: [2, 5], basis: "Estimate: a decision, no console work." },
        actions: [
          {
            do: "Choose an OAuth app if your agent acts as each user across the repositories they can reach, and broad scopes like repo are acceptable to your users.",
          },
          {
            do: "Consider a GitHub App instead if users should pick individual repositories, or your agent should act as itself. GitHub recommends GitHub Apps; this guide doesn't cover them.",
          },
        ],
        claims: [copy("s-gh-app-rec"), copy("v-own-app-fast")],
      },
      {
        id: "owner",
        short: "Owner",
        owner: "you-only",
        effort: "low",
        title: "Register it under the account that should own it",
        why: "Users see the owner on the authorize screen, and the app belongs to whoever created it.",
        ownerWhy: "Your account and organisation.",
        time: { activeMin: [2, 5], basis: "Estimate." },
        actions: [
          {
            do: "For a company product, register the app under your company's GitHub organisation (you need to be an organisation owner or admin), so it doesn't belong to one person.",
          },
          { do: "A personal account is fine for a prototype; you can transfer the app to an organisation later." },
        ],
        pitfalls: [
          {
            what: "The app was created under a personal account and now belongs to that person.",
            fix: "Use Transfer ownership in the app's settings to move it to the organisation.",
            claimIds: ["s-owner-transfer"],
          },
        ],
        claims: [copy("s-owner-account"), copy("s-owner-transfer"), copy("s-app-limit")],
      },
      {
        id: "scopes",
        short: "Scopes",
        owner: "done-for-you",
        effort: "none",
        title: "Pick the narrowest scopes",
        why: "Users see every scope on the authorize screen, and organisation owners judge the app by them.",
        ownerWhy: "Tick what your agent needs in the questions at the top; the code below requests exactly those.",
        time: { activeMin: [1, 2], basis: "Estimate." },
        actions: [
          {
            do: "In the questions at the top, tick only what your agent needs. Your selection: {{scopeList}}.",
          },
          {
            do: "repo grants read and write to every repository the user can reach, private ones included. If public repositories are enough, use public_repo.",
          },
        ],
        pitfalls: [
          {
            what: "A user who already authorized the app isn't shown the consent screen again, so a new scope you add isn't obvious to them.",
            fix: "When you add scopes, tell users; GitHub asks again only for the scopes they haven't granted.",
            claimIds: ["s-scope-skip"],
          },
        ],
        claims: [copy("s-scope-format"), copy("s-scope-skip")],
      },
    ],
  },
  {
    id: "register",
    kind: "core",
    title: "Register the OAuth app",
    summary:
      "About two minutes, with no review and no legal prompt. Your agent can fill the form; you generate the secret.",
    steps: [
      {
        id: "register",
        short: "Register app",
        owner: "your-agent",
        effort: "low",
        title: "Register a new OAuth app",
        why: "The registration gives you a client ID and the callback URL GitHub will send users back to.",
        ownerWhy: "Form filling in your signed-in browser; nothing to accept.",
        time: { activeMin: [2, 3], basis: "Measured in an earlier hands-on test: about 2 minutes." },
        actions: [
          {
            do: "Open Settings › Developer settings › OAuth apps › New OAuth app. For an organisation: the organisation's Settings › Developer settings › OAuth apps.",
            url: "https://github.com/settings/applications/new",
          },
          {
            do: "Fill in the form with public information only.",
            values: [
              { field: "Application name", value: "{{appName}}" },
              { field: "Homepage URL", value: "{{homepage}}" },
              { field: "Application description", value: "{{appName}} {{purpose}}." },
              { field: "Authorization callback URL", value: "{{redirectUri}}" },
            ],
          },
          {
            do: "Leave Enable Device Flow unticked, then click Register application.",
            expect: "The app's page, with its Client ID.",
          },
          {
            do: "Leave “Expire user access tokens” ticked: tokens last 8 hours and your code refreshes them.",
          },
        ],
        artifacts: ["config"],
        pitfalls: [
          {
            what: "The callback URL in the app doesn't match the redirect_uri your code sends.",
            error: "redirect_uri_mismatch",
            fix: "Register the exact callback URL in the app settings. You can add several callback URLs.",
            claimIds: ["b-redirect-mismatch", "b-redirect-mismatch-fix"],
          },
        ],
        agentTask: task(
          "On github.com, signed in as me, open Settings › Developer settings › OAuth apps › New OAuth app (https://github.com/settings/applications/new). Fill in: Application name “{{appName}}”, Homepage URL {{homepage}}, Application description “{{appName}} {{purpose}}.”, Authorization callback URL {{redirectUri}}. Leave Enable Device Flow unticked. Click Register application, then tell me the app page has opened. Do not click Generate a new client secret.",
        ),
        claims: [
          copy("s-register-path"),
          copy("s-register-fields"),
          copy("s-register-public"),
          copy("s-branding-visible"),
          copy("s-register-noreview"),
          copy("s-callback-max"),
          copy("s-redirect-exact"),
          copy("b-redirect-mismatch"),
          copy("b-redirect-mismatch-fix"),
          copy("s-token-expiry-default"),
          copy("s-token-life"),
        ],
      },
      {
        id: "secret",
        short: "Client secret",
        owner: "you-only",
        effort: "low",
        title: "Generate a client secret and store it",
        why: "Your server exchanges codes for tokens with the client ID and secret. Anyone with the secret can act as your app.",
        ownerWhy: "A secret: keep it away from agents that read the page.",
        time: { activeMin: [1, 3], basis: "Estimate." },
        actions: [
          { do: "On the app's page, click Generate a new client secret and confirm if GitHub asks." },
          {
            do: "Copy it straight into your secret store or a local .env file as GITHUB_CLIENT_SECRET, with the Client ID as GITHUB_CLIENT_ID. Never commit it.",
          },
        ],
      },
    ],
  },
  {
    id: "connect",
    kind: "core",
    title: "Connect your first account",
    summary: "Run the generated code, authorize as yourself, and see the first API call succeed.",
    steps: [
      {
        id: "code",
        short: "Generate code",
        owner: "done-for-you",
        effort: "none",
        title: "Get the OAuth code for your stack",
        why: "The authorization request, token exchange, refresh and first call, with state and PKCE, filled with your details.",
        ownerWhy: "Generated here from your details; no packages to install.",
        time: { activeMin: [5, 10], basis: "Estimate: copy, set two environment variables, run." },
        actions: [
          { do: "Pick a language below, save the file, set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, and run it." },
        ],
        artifacts: ["code"],
        claims: [copy("s-pkce"), copy("s-test-code")],
      },
      {
        id: "authorize",
        short: "Authorize",
        owner: "you-only",
        effort: "low",
        title: "Authorize the app on GitHub's screen",
        why: "This is the screen your users will see: your app's name, its owner and the scopes.",
        ownerWhy: "Consent is always the user's own click.",
        time: { activeMin: [1, 2], basis: "Estimate." },
        actions: [
          {
            do: "Open the URL the code prints. Check the screen says Authorize {{appName}} with your owner name and the scopes you chose, then click Authorize.",
            expect: "The browser shows “Connected” and the terminal prints your GitHub login.",
          },
        ],
        pitfalls: [
          {
            what: "The code was used twice or more than 10 minutes passed.",
            error: "bad_verification_code",
            fix: "Restart the flow to get a new code.",
            claimIds: ["b-bad-code", "b-bad-code-fix"],
          },
        ],
        claims: [copy("s-test-screen"), copy("b-bad-code"), copy("b-bad-code-fix")],
      },
      {
        id: "first-call",
        short: "Tokens + first call",
        owner: "done-for-you",
        effort: "none",
        title: "Exchange the code, refresh, and make the first API call",
        why: "Proves the whole loop works before you build on it.",
        ownerWhy: "The generated code does it.",
        time: { activeMin: [0, 1], basis: "Estimate: the code runs it in seconds." },
        actions: [
          {
            do: "The code exchanges the code for tokens, refreshes once and calls GET /user.",
            expect: "1. Code exchanged. 2. Refreshed. 3. GitHub GET /user: 200, with your login.",
          },
          { do: "Store the refresh token encrypted; your agent refreshes the access token every 8 hours." },
        ],
        pitfalls: [
          {
            what: "Refreshing with an old or expired refresh token.",
            error: "bad_refresh_token",
            fix: "Store the new refresh token after each refresh; if it expired, the user authorizes again.",
            claimIds: ["b-bad-refresh", "b-bad-refresh-fix"],
          },
        ],
        claims: [
          copy("s-aa-refresh"),
          copy("s-token-refresh-use"),
          copy("b-bad-refresh"),
          copy("b-bad-refresh-fix"),
          copy("s-test-revalidate"),
        ],
      },
    ],
  },
  {
    id: "organisations",
    kind: "launch",
    title: "Get organisations to approve the app",
    summary:
      "GitHub doesn't review the app, but organisations can restrict OAuth apps. Then an owner approves it before members can use it with the organisation's repositories.",
    steps: [
      {
        id: "org-approval",
        short: "Org approval",
        owner: "customer-admin",
        effort: "low",
        title: "An organisation owner approves the app",
        why: "With OAuth app access restrictions on, members can only request access; nothing reaches the organisation's repositories until an owner approves.",
        ownerWhy: "Only the organisation's owner can approve.",
        when: ORGS,
        time: {
          activeMin: [5, 15],
          waitDays: [0, 5],
          basis: "Estimate: no source gives a time; it depends on how fast the owner responds.",
        },
        actions: [
          {
            do: "When a user hits the restriction, they click Request access on the authorize screen; owners are notified.",
          },
          {
            do: "Send the owner the note below. They approve under Settings › Third-party Access › OAuth app policy.",
          },
        ],
        artifacts: ["admin-note"],
        pitfalls: [
          {
            what: "The organisation restricts OAuth apps and hasn't approved yours.",
            error: "organization has enabled OAuth App access restrictions",
            fix: "An organisation owner approves the app under Settings › Third-party Access › OAuth app policy.",
            claimIds: ["s-org-error", "b-org-restrictions-fix"],
            blocker: true,
          },
          {
            what: "The organisation enforces SAML single sign-on.",
            fix: "The member signs in through the organisation's identity provider first, then authorizes.",
            claimIds: ["s-org-saml"],
          },
        ],
        claims: [
          copy("s-org-default"),
          copy("s-org-restrict"),
          copy("s-org-where"),
          copy("s-org-error"),
          copy("b-org-restrictions-fix"),
          copy("s-org-saml"),
          copy("s-org-approval-time"),
        ],
      },
    ],
  },
  {
    id: "marketplace",
    kind: "launch",
    title: "List on GitHub Marketplace (optional)",
    summary: "Only the listing is reviewed, and GitHub publishes no timeline. Users can authorize your app without it.",
    steps: [
      {
        id: "listing",
        short: "Marketplace listing",
        owner: "you-only",
        effort: "medium",
        title: "Submit a Marketplace listing",
        why: "A listing makes the app discoverable; it isn't needed for users to connect.",
        ownerWhy: "Submitting for review is yours to do.",
        when: { marketplace: ["yes"] },
        time: {
          activeMin: [60, 180],
          waitDays: [7, 35],
          basis:
            "Estimate. The wait is from one unofficial community reply (1–3 weeks, often 3–5 or more); GitHub publishes no timeline.",
        },
        actions: [
          {
            do: "Prepare the listing: description, screenshots, pricing plan and support contact, then submit it for review.",
          },
          {
            do: "If it stays pending for weeks, check the listing for anything blocking review, then contact GitHub Support.",
          },
        ],
        pitfalls: [
          {
            what: "The listing has stayed “Pending for publish” for weeks.",
            fix: "Check the listing for anything that blocks review, then contact GitHub Support.",
            claimIds: ["s-public-market-support"],
          },
        ],
        claims: [
          copy("s-public-market-wait"),
          copy("s-public-market-pending"),
          copy("s-public-market-support"),
          copy("s-public-market-install"),
        ],
      },
    ],
  },
  {
    id: "ongoing",
    kind: "ongoing",
    title: "Run it in production",
    summary: "Keep tokens alive and let users disconnect cleanly.",
    steps: [
      {
        id: "tokens",
        short: "Token upkeep",
        owner: "your-agent",
        effort: "low",
        title: "Refresh tokens and stay under the token limits",
        why: "Access tokens last 8 hours; an unused refresh token expires after 6 months; too many new tokens revoke old ones.",
        ownerWhy: "Your coding agent writes this into your app.",
        time: { activeMin: [30, 60], basis: "Estimate: one-off code in your app." },
        actions: [
          {
            do: "Refresh before the 8-hour expiry, and store the new refresh token each time (the old one stops working).",
          },
          { do: "Reuse a user's existing token instead of starting a new authorization on each sign-in." },
        ],
        pitfalls: [
          {
            what: "More than 10 tokens for the same user, app and scopes: GitHub revokes the oldest.",
            fix: "Reuse and refresh existing tokens instead of creating a new one on each sign-in.",
            claimIds: ["b-token-limit", "b-token-limit-fix"],
          },
        ],
        claims: [copy("s-aa-idle"), copy("b-token-limit"), copy("b-token-limit-fix")],
      },
      {
        id: "revoke",
        short: "Disconnect",
        owner: "you-only",
        effort: "low",
        title: "Tell users how to disconnect",
        why: "Users can revoke the app on GitHub at any time; your app should cope and say where.",
        ownerWhy: "Your product's wording.",
        time: { activeMin: [10, 20], basis: "Estimate." },
        actions: [{ do: "Link users to GitHub's Settings › Applications › Authorized OAuth Apps to revoke access." }],
        claims: [copy("s-aa-revoke"), copy("s-aa-keys")],
      },
    ],
  },
];

const guide = {
  schemaVersion: "lab-2",
  slug: "github",
  product: "GitHub",
  provider: "GitHub",
  lastReviewed: D,
  headline: "Let your users connect their GitHub to your app",
  tagline: "Register your own GitHub OAuth app, make your first API call, and get organisations to approve it.",
  intro:
    "You need a GitHub account, and to be an owner of your company's organisation if it should own the app. Answer the four questions below and the page keeps only the steps you need, each with what to click, what you should see, and the fix if you don't.",
  testedHandsOn: false,
  prerequisites: [
    { id: "account", need: "A GitHub account", why: "You register the app while signed in.", stepId: "owner" },
    {
      id: "org-owner",
      need: "Owner or admin rights in your company's GitHub organisation",
      why: "To register the app under the organisation.",
      when: { owner: ["org"] },
      stepId: "owner",
    },
    {
      id: "server",
      need: "A server URL for the OAuth callback (localhost is fine to start)",
      why: "GitHub redirects users there with the code.",
      stepId: "register",
    },
    {
      id: "homepage",
      need: "A public homepage URL",
      why: "Users see it on the authorize screen.",
      stepId: "register",
    },
    {
      id: "org-contact",
      need: "A contact at each customer organisation that restricts OAuth apps",
      why: "Only an owner can approve your app there.",
      when: ORGS,
      stepId: "org-approval",
    },
  ],
  questions: [
    {
      id: "owner",
      label: "Who will own the app?",
      kind: "single",
      options: [
        { value: "personal", label: "My personal account" },
        { value: "org", label: "My company's organisation" },
      ],
      default: ["org"],
    },
    {
      id: "orgs",
      label: "Whose repositories will your agent work in?",
      kind: "single",
      options: [
        { value: "personal", label: "Users' own repositories only" },
        { value: "org", label: "Organisations' repositories too" },
      ],
      default: ["org"],
    },
    {
      id: "marketplace",
      label: "List it on GitHub Marketplace?",
      kind: "single",
      options: [
        { value: "no", label: "No" },
        { value: "yes", label: "Yes" },
      ],
      default: ["no"],
    },
    {
      id: "scopes",
      label: "What does your agent need to do on GitHub?",
      kind: "multi",
      options: [
        ["read:user", "Read the user's profile"],
        ["user:email", "Read the user's email addresses"],
        ["public_repo", "Read and write public repositories"],
        ["repo", "Read and write all repositories, private too"],
        ["read:org", "Read organisation membership"],
        ["workflow", "Update GitHub Actions workflows"],
        ["notifications", "Read notifications"],
      ].map(([value, label]) => ({ value, label, detail: value })),
      default: ["repo"],
    },
  ],
  scopeQuestion: "scopes",
  launch: {
    noneWhen: { marketplace: ["no"] },
    none: { value: "No review", note: "GitHub doesn't review OAuth apps; users can authorize at once" },
    as: { question: "marketplace", labels: { yes: "on GitHub Marketplace" } },
  },
  fields: [
    { id: "appName", label: "App name", default: "Acme Agent" },
    { id: "domain", label: "Your domain", default: "acme-agent.example", placeholder: "example.com" },
    {
      id: "redirectUri",
      label: "Callback URL (where GitHub sends users back to your app)",
      default: "http://localhost:8787/oauth/callback",
    },
    {
      id: "purpose",
      label: "What your agent does on GitHub (one sentence, after the app name)",
      default: "reviews pull requests and suggests fixes",
      wide: true,
    },
  ],
  oauth: {
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    envPrefix: "GITHUB",
    filename: "github-oauth",
    tokenAcceptJson: true,
    errorsWith200: true,
    accessTokenLife: "8 hours",
    redirectLabel: "the app's Authorization callback URL",
    firstCall: {
      method: "GET",
      url: "https://api.github.com/user",
      label: "GitHub GET /user",
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      fields: ["login", "id"],
    },
  },
  drafts: DRAFTS,
  phases,
};

// Hands-on findings are applied here after the session (see docs/evidence/hands-on/github-lab.md).
const step = stepIn(phases);
void step;
void media;
void claim;

write(guide);
