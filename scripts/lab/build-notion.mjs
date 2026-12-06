// Builds data/lab/notion.json: the Notion timeline guide.
// Built from the reviewed library guide (data/library/notion.json, claims copied by ID,
// Composio excluded); the hands-on run adds measured times, screenshots and tested claims ("lab-…").
// Run: node scripts/lab/build-notion.mjs
import { builder, task } from "./lib.mjs";

const D = "2026-12-06";
const { copy, write } = builder("notion", D, {
  LAB: [
    "https://github.com/Arvind710/oauth-path/blob/main/docs/evidence/hands-on/notion-lab.md",
    "Hands-on log: Notion end to end",
  ],
});

const LISTED = { marketplace: ["yes"] };

const DRAFTS = [
  {
    key: "config",
    lang: "text",
    title: "Values for the new connection",
    use: "Each line is a field in Notion's Developer portal and the value to enter. Users see the name and icon on the consent screen.",
    body: [
      "New connection",
      "  Name: {{appName}}",
      "  Authentication method: OAuth",
      "  Installable in: {{answer_install}}",
      "  Redirect URI: {{redirectUri}}",
      "Configuration tab",
      "  Capabilities: {{scopeNames}}",
      "  Website / homepage: https://{{domain}}",
    ].join("\n"),
  },
  {
    key: "select-pages",
    lang: "markdown",
    title: "Help text for your users: which pages to share",
    use: "Show this next to your Connect Notion button. On Notion's screen users pick the pages your agent can see; if they pick none, it sees nothing.",
    body: `**Connecting Notion to {{appName}}**

1. Click **Connect Notion** and choose your workspace at the top of Notion's screen.
2. Click **Select pages** and tick the pages {{appName}} should work with. Sub-pages are included.
3. Click **Allow access**.

{{appName}} can only see the pages you select. To add more later, open a page in Notion, click **•••** › **Connections**, and add {{appName}}.`,
  },
];

const phases = [
  {
    id: "decide",
    kind: "core",
    title: "Decide what you need",
    summary:
      "Three choices before you open the portal: OAuth or an API token, which workspaces can install the connection, and its capabilities. Notion doesn't review connections; the second choice can't be changed later.",
    steps: [
      {
        id: "need-app",
        short: "OAuth?",
        owner: "you-only",
        effort: "low",
        title: "Confirm you need an OAuth connection",
        why: "An API token works for one workspace. Your agent serves users in their own workspaces, so it needs OAuth.",
        ownerWhy: "A product decision.",
        time: { activeMin: [2, 5], basis: "Estimate: a decision, no portal work." },
        actions: [
          {
            do: "Choose OAuth if users connect their own Notion workspaces to your agent. That is this guide.",
          },
          {
            do: "An API token (internal connection) is enough only if the agent works in a single workspace you own.",
          },
        ],
        claims: [copy("s-oauth-needed"), copy("s-per-user")],
      },
      {
        id: "install-scope",
        short: "Installable in",
        owner: "you-only",
        effort: "low",
        title: "Choose which workspaces can install it",
        why: "You set this when you create the connection and can't change it afterwards.",
        ownerWhy: "A product decision that can't be undone.",
        time: { activeMin: [2, 5], basis: "Estimate." },
        actions: [
          {
            do: "Any workspace: anyone can connect, and only this kind can be listed on the Marketplace. Right for a product with many customers.",
          },
          {
            do: "Selected workspaces: only the workspaces you pick, never listed. Right for an internal tool.",
          },
        ],
        pitfalls: [
          {
            what: "You chose selected workspaces and later want a Marketplace listing.",
            fix: "Create a new connection with “Any workspace”; the setting can't be changed.",
            claimIds: ["s-scope-relist"],
          },
        ],
        claims: [copy("s-scope-choice"), copy("s-scope-private"), copy("s-scope-relist")],
      },
      {
        id: "capabilities",
        short: "Capabilities",
        owner: "done-for-you",
        effort: "none",
        title: "Pick the capabilities your agent needs",
        why: "Notion has no OAuth scopes. The connection's capabilities decide what it can do in the pages users share, and users see them on the consent screen.",
        ownerWhy: "Tick them in the questions at the top; the config below lists them.",
        time: { activeMin: [1, 2], basis: "Estimate." },
        actions: [{ do: "Your selection: {{scopeNames}}. You set them on the connection's Configuration tab." }],
        claims: [copy("s-capabilities"), copy("s-capability-list")],
      },
    ],
  },
  {
    id: "create",
    kind: "core",
    title: "Create the OAuth connection",
    summary:
      "A few minutes in Notion's Developer portal. Your agent fills the form; you click Create, which accepts Notion's Developer Terms, and copy the secret.",
    steps: [
      {
        id: "create",
        short: "New connection",
        owner: "your-agent",
        effort: "low",
        title: "Fill in a new OAuth connection",
        why: "The connection gives you a client ID and secret and holds your redirect URIs.",
        ownerWhy: "Form filling in your signed-in browser; it stops before Create.",
        time: {
          activeMin: [2, 3],
          basis: "Measured in an earlier hands-on test: about 3 minutes, including the result page.",
        },
        actions: [
          {
            do: "Open Notion's Developer portal, Connections, and click New connection. Be in the workspace that should own it: it becomes the development workspace for good.",
            url: "https://app.notion.com/developers/connections",
          },
          {
            do: "Fill in the form.",
            values: [
              { field: "Name", value: "{{appName}}" },
              { field: "Authentication method", value: "OAuth" },
              { field: "Installable in", value: "{{answer_install}}" },
              { field: "Redirect URI", value: "{{redirectUri}}" },
            ],
          },
        ],
        artifacts: ["config"],
        pitfalls: [
          {
            what: "The connection was created in the wrong workspace.",
            fix: "The development workspace can't be changed: create a new connection from the right workspace.",
            claimIds: ["s-dev-workspace"],
          },
        ],
        agentTask: task(
          "In Notion's Developer portal (https://app.notion.com/developers/connections), signed in as me, click New connection. Fill in: Name “{{appName}}”, Authentication method OAuth, Installable in “{{answer_install}}”, Redirect URI {{redirectUri}}. Don't click Create: tell me the form is ready.",
        ),
        claims: [copy("s-portal-location"), copy("s-new-connection-oauth"), copy("s-dev-workspace")],
      },
      {
        id: "terms",
        short: "Create (terms)",
        owner: "you-only",
        effort: "low",
        title: "Click Create, accepting Notion's Developer Terms",
        why: "Creating the connection accepts the Notion Developer Terms, which is yours to agree to.",
        ownerWhy: "Accepting terms is always a person's decision.",
        time: { activeMin: [1, 2], basis: "Estimate." },
        actions: [{ do: "Read the terms line under the form, then click Create.", expect: "The connection's page." }],
        claims: [copy("s-terms")],
      },
      {
        id: "configure",
        short: "Configuration",
        owner: "your-agent",
        effort: "low",
        title: "Set the capabilities and basic information",
        why: "Capabilities decide what the connection can do; the name and icon are what users see when they connect.",
        ownerWhy: "Checkbox and form work in your signed-in browser.",
        time: { activeMin: [2, 4], basis: "Estimate." },
        actions: [
          {
            do: "On the Configuration tab, tick exactly these capabilities: {{scopeNames}}. Save.",
          },
          {
            do: "Optionally add a public template page under “Notion URL for optional template”, so users can duplicate it while connecting.",
          },
        ],
        agentTask: task(
          "In Notion's Developer portal, open the connection “{{appName}}”, Configuration tab. Tick exactly these capabilities: {{scopeNames}}; untick any others. Save. Don't reveal or copy the client secret.",
        ),
        claims: [copy("s-template")],
      },
      {
        id: "secret",
        short: "Client secret",
        owner: "you-only",
        effort: "low",
        title: "Copy the client ID and secret",
        why: "Your server exchanges codes for tokens with them. Anyone with the secret can act as your connection.",
        ownerWhy: "A secret: keep it away from agents that read the page.",
        time: { activeMin: [1, 3], basis: "Estimate." },
        actions: [
          {
            do: "On the Configuration tab, copy the OAuth client ID and OAuth client secret into your secret store or a local .env file as NOTION_CLIENT_ID and NOTION_CLIENT_SECRET. Never commit them.",
          },
        ],
      },
    ],
  },
  {
    id: "connect",
    kind: "core",
    title: "Connect your first workspace",
    summary: "Run the generated code, share pages as yourself, and see the first API call succeed.",
    steps: [
      {
        id: "code",
        short: "Generate code",
        owner: "done-for-you",
        effort: "none",
        title: "Get the OAuth code for your stack",
        why: "The authorization request, token exchange, refresh and first call, filled with your details.",
        ownerWhy: "Generated here from your details; no packages to install.",
        time: { activeMin: [5, 10], basis: "Estimate: copy, set two environment variables, run." },
        actions: [
          { do: "Pick a language below, save the file, set NOTION_CLIENT_ID and NOTION_CLIENT_SECRET, and run it." },
        ],
        artifacts: ["code"],
        claims: [copy("s-auth-url"), copy("s-token-exchange")],
      },
      {
        id: "authorize",
        short: "Select pages",
        owner: "you-only",
        effort: "low",
        title: "Choose a workspace and select pages on Notion's screen",
        why: "This is what your users will see. They choose exactly which pages your agent can reach.",
        ownerWhy: "Consent is always the user's own click.",
        time: { activeMin: [1, 3], basis: "Estimate." },
        actions: [
          {
            do: "Open the URL the code prints. Check the workspace at the top, click Select pages, tick a test page, then Allow access.",
            expect: "The browser shows “Connected” and the terminal prints the token exchange and the first call.",
          },
        ],
        artifacts: ["select-pages"],
        pitfalls: [
          {
            what: "The user didn't select any pages, so the agent connects but finds nothing.",
            fix: "Tell users which pages to select (help text below); they can add pages later from a page's Connections menu.",
            claimIds: ["b-no-pages", "b-no-pages-fix"],
          },
          {
            what: "The user cancelled.",
            error: "access_denied",
            fix: "Handle the error parameter on your redirect URI and let the user start again.",
            claimIds: ["b-cancel", "b-cancel-retry"],
          },
        ],
        claims: [
          copy("s-see-capabilities"),
          copy("s-see-picker"),
          copy("s-see-footer"),
          copy("b-no-pages"),
          copy("b-no-pages-fix"),
          copy("b-cancel"),
          copy("b-cancel-retry"),
        ],
      },
      {
        id: "first-call",
        short: "Tokens + first call",
        owner: "done-for-you",
        effort: "none",
        title: "Exchange the code, refresh, and make the first API call",
        why: "Until the code is exchanged, the connection has no access to the selected pages.",
        ownerWhy: "The generated code does it.",
        time: { activeMin: [0, 1], basis: "Estimate: the code runs it in seconds." },
        actions: [
          {
            do: "The code exchanges the code for tokens, refreshes once and calls GET /v1/users/me.",
            expect: "1. Code exchanged. 2. Refreshed. 3. Notion GET /v1/users/me: 200, with the connection's bot user.",
          },
          { do: "Store the access token, refresh token and bot_id for each user, encrypted." },
        ],
        pitfalls: [
          {
            what: "The token request was rejected.",
            error: "invalid_client",
            fix: "Check the connection uses OAuth and the request sends HTTP Basic auth of client ID and secret with grant_type authorization_code.",
            claimIds: ["b-invalid-client", "b-invalid-client-fix"],
          },
          {
            what: "The user clicked Allow access but your server never exchanged the code: the connection gets no access.",
            fix: "Complete the token exchange and store the tokens; failures return a JSON body with an error field.",
            claimIds: ["b-no-exchange", "b-no-exchange-fix"],
          },
        ],
        claims: [
          copy("b-invalid-client"),
          copy("b-invalid-client-fix"),
          copy("b-no-exchange"),
          copy("b-no-exchange-fix"),
          copy("s-store"),
        ],
      },
    ],
  },
  {
    id: "marketplace",
    kind: "launch",
    title: "List on the Notion Marketplace (optional)",
    summary: "Only the listing is reviewed, after a security review. Users can connect without it.",
    steps: [
      {
        id: "listing",
        short: "Marketplace listing",
        owner: "you-only",
        effort: "medium",
        title: "Submit a Marketplace listing",
        why: "A listing makes the connection discoverable; it isn't needed for users to connect.",
        ownerWhy: "Submitting for review is yours to do.",
        when: LISTED,
        time: {
          activeMin: [60, 180],
          waitDays: [7, 14],
          basis: "Work: estimate. Wait: Notion says to expect a reply in 5–10 business days.",
        },
        actions: [
          {
            do: "You need to be a connection owner and an owner or admin of your Marketplace profile.",
          },
          {
            do: "In the Marketplace listing dashboard, Listings › Connections, choose Publish a connection under Drafts, fill in the details, save, and submit for review.",
          },
          { do: "You can't edit the listing while it waits; track it under Listings › Connections." },
        ],
        pitfalls: [
          {
            what: "The listing was rejected.",
            fix: "Fix the issues in Notion's email and resubmit.",
            claimIds: ["b-rejected", "b-rejected-resubmit"],
          },
        ],
        claims: [
          copy("s-cl-scope"),
          copy("s-cl-roles"),
          copy("s-cl-security"),
          copy("s-listing-wait"),
          copy("s-submit-path"),
          copy("s-no-edit"),
          copy("b-rejected"),
          copy("b-rejected-resubmit"),
        ],
      },
    ],
  },
  {
    id: "ongoing",
    kind: "ongoing",
    title: "Run it in production",
    summary: "Keep tokens fresh and help users share the right pages.",
    steps: [
      {
        id: "tokens",
        short: "Token upkeep",
        owner: "your-agent",
        effort: "low",
        title: "Refresh tokens and save the new pair each time",
        why: "Refreshing returns a new access token and a new refresh token; the old pair stops being the one to use.",
        ownerWhy: "Your coding agent writes this into your app.",
        time: { activeMin: [30, 60], basis: "Estimate: one-off code in your app." },
        actions: [
          { do: "Refresh with grant_type refresh_token at the same token endpoint, and store both new tokens." },
          { do: "Notion doesn't document how long tokens last: refresh when a call returns 401, not on a timer." },
        ],
        claims: [copy("s-refresh"), copy("s-rotate-tokens"), copy("s-token-lifetime")],
      },
      {
        id: "pages",
        short: "More pages",
        owner: "you-only",
        effort: "low",
        title: "Tell users how to share more pages",
        why: "The agent only ever sees pages users shared with it.",
        ownerWhy: "Your product's wording.",
        time: { activeMin: [10, 20], basis: "Estimate." },
        actions: [
          {
            do: "Show the help text from step “Select pages” in your app, and say what the agent can't see when a page isn't shared.",
          },
        ],
        claims: [copy("s-see-reauth")],
      },
    ],
  },
];

const guide = {
  schemaVersion: "lab-2",
  slug: "notion",
  product: "Notion",
  provider: "Notion",
  lastReviewed: D,
  headline: "Let your users connect their Notion to your app",
  tagline: "Create your own Notion OAuth connection, make your first API call, and help users share the right pages.",
  intro:
    "You need a Notion account in the workspace that should own the connection. Answer the three questions below and the page keeps only the steps you need, each with what to click, what you should see, and the fix if you don't.",
  testedHandsOn: false,
  prerequisites: [
    {
      id: "workspace",
      need: "A Notion account in the workspace that should own the connection",
      why: "It becomes the development workspace and can't be changed.",
      stepId: "create",
    },
    {
      id: "server",
      need: "A server URL for the OAuth callback",
      why: "Notion redirects users there with the code.",
      stepId: "create",
    },
    {
      id: "profile",
      need: "An owner or admin role on your Notion Marketplace profile",
      why: "Needed to publish a listing.",
      when: LISTED,
      stepId: "listing",
    },
  ],
  questions: [
    {
      id: "install",
      label: "Which workspaces can install it?",
      kind: "single",
      options: [
        { value: "any", label: "Any workspace (public)", text: "Any workspace" },
        {
          value: "selected",
          label: "Only workspaces I choose",
          text: "Or select 1 or more workspaces (then pick them)",
        },
      ],
      default: ["any"],
    },
    {
      id: "marketplace",
      label: "List it on the Notion Marketplace?",
      kind: "single",
      options: [
        { value: "no", label: "No" },
        { value: "yes", label: "Yes" },
      ],
      default: ["no"],
    },
    {
      id: "capabilities",
      label: "What does your agent need to do in Notion?",
      kind: "multi",
      options: [
        ["read-content", "Read content"],
        ["update-content", "Update content"],
        ["insert-content", "Insert content"],
        ["read-comments", "Read comments"],
        ["insert-comments", "Insert comments"],
        ["user-no-email", "Read user information without email"],
        ["user-email", "Read user information with email"],
      ].map(([value, label]) => ({ value, label })),
      default: ["read-content", "user-no-email"],
    },
  ],
  scopeQuestion: "capabilities",
  invalid: [
    {
      when: { install: ["selected"], marketplace: ["yes"] },
      reason: "Only connections installable in any workspace can be listed on the Marketplace.",
    },
  ],
  launch: {
    noneWhen: { marketplace: ["no"] },
    none: { value: "No review", note: "Notion doesn't review OAuth connections; workspaces can connect at once" },
    as: { question: "marketplace", labels: { yes: "on the Notion Marketplace" } },
  },
  fields: [
    { id: "appName", label: "App name", default: "Acme Agent" },
    { id: "domain", label: "Your domain", default: "acme-agent.example", placeholder: "example.com" },
    {
      id: "redirectUri",
      label: "Redirect URI (where Notion sends users back to your app)",
      default: "http://localhost:8787/oauth/callback",
    },
    {
      id: "purpose",
      label: "What your agent does in Notion (one sentence, after the app name)",
      default: "drafts weekly reports from your project pages",
      wide: true,
    },
  ],
  oauth: {
    authorize: "https://api.notion.com/v1/oauth/authorize",
    token: "https://api.notion.com/v1/oauth/token",
    envPrefix: "NOTION",
    filename: "notion-oauth",
    scopeParam: false,
    scopeNote: "Notion's permissions are the capabilities set on the connection's Configuration tab.",
    pkce: false,
    clientAuth: "basic",
    tokenFormat: "json",
    grantedScope: false,
    accessTokenLife: "its lifetime isn't documented",
    redirectLabel: "one of the connection's redirect URIs",
    authParams: [{ key: "owner", value: "user", curl: true }],
    firstCall: {
      method: "GET",
      url: "https://api.notion.com/v1/users/me",
      label: "Notion GET /v1/users/me",
      headers: { "Notion-Version": "2022-06-28" },
      fields: ["type", "name"],
    },
  },
  drafts: DRAFTS,
  phases,
};

write(guide);
