// Builds data/lab/shopify.json: the Shopify timeline guide.
// Built from the reviewed library guide (data/library/shopify.json, claims copied by ID,
// Composio excluded) and the hands-on run of 2026-12-06 (docs/evidence/hands-on/shopify-lab.md,
// LSH1–LSH14): measured times, screenshots and tested claims ("lab-…").
// Run: node scripts/lab/build-shopify.mjs
import { builder, media, task, addLinks, markNotTried } from "./lib.mjs";

const D = "2026-12-06";
const { copy, claim, measured, write } = builder("shopify", D, {
  LAB: [
    "https://github.com/Arvind710/oauth-guide/blob/main/docs/evidence/hands-on/shopify-lab.md",
    "Hands-on log: Shopify end to end",
  ],
});
const lab = (id, text, quote, anchor) => claim(id, text, "T", "LAB", quote, anchor);

const ONE = { stores: ["one"] };
const MANY = { stores: ["many"] };
const CUSTOMER_DATA = { stores: ["many"], scopes: ["read_orders", "read_customers"] };

const DRAFTS = [
  {
    key: "config",
    lang: "text",
    title: "Values for the new app",
    use: "Each line is a field on the Dev Dashboard's Create app page and the value to enter.",
    body: [
      "Create app",
      "  App name: {{appName}}  (it can't contain “Shopify”)",
      "  App URL: https://{{domain}}",
      "  Embed app in Shopify admin: untick (your agent runs outside the admin)",
      "  Allowed redirection URL(s): {{redirectUri}}",
      "  Use legacy install flow: leave unticked",
      "  Scopes: {{scopeList}}",
      "Then Create app, and Release in the dialog that follows.",
    ].join("\n"),
  },
  {
    key: "merchant-note",
    lang: "text",
    title: "Note to the store owner, with the install link",
    use: "Send to the merchant with the link from Distribution › Generate link. Only the store's owner (or staff with app permissions) can install it.",
    body: `Subject: Install {{appName}} on your Shopify store

Hi,

Here is the install link for {{appName}}: [paste the link from the Dev Dashboard]

1. Open the link while signed in to your store's admin.
2. Check the access listed under “This app needs access to:” ({{scopeList}}).
3. Click Install.

{{appName}} {{purpose}}. Shopify doesn't review apps installed this way, so please check the access before you install. You can uninstall it any time under Settings › Apps.

Thank you.`,
  },
];

const phases = [
  {
    id: "decide",
    kind: "core",
    title: "Decide what you need",
    summary:
      "Three choices before you open the Dev Dashboard: how your agent connects, which stores will install it, and its scopes. Only installs on many unrelated stores need Shopify's review.",
    steps: [
      {
        id: "need-app",
        short: "Code grant?",
        owner: "you-only",
        effort: "low",
        title: "Confirm your agent uses the authorization code grant",
        why: "An agent that runs outside the Shopify admin is a standalone app: it sends merchants to an authorize URL and gets a code back. Embedded apps use a different flow.",
        ownerWhy: "A product decision.",
        time: { activeMin: [2, 5], basis: "Estimate: a decision, no dashboard work." },
        actions: [
          {
            do: "Your agent runs on your own server and calls the Admin API for merchants: that's a standalone app with the authorization code grant. That is this guide.",
          },
          {
            do: "If you're building an app that lives inside the Shopify admin, start from Shopify's app template instead: embedded apps use token exchange.",
          },
        ],
        claims: [copy("s-grant-vs-token-exchange")],
      },
      {
        id: "distribution",
        short: "Which stores",
        owner: "you-only",
        effort: "low",
        title: "Choose which stores will install it",
        why: "It decides the distribution method, which you can't change later, and whether Shopify reviews the app.",
        ownerWhy: "A product decision that can't be undone.",
        time: { activeMin: [2, 5], basis: "Estimate: a decision, no dashboard work." },
        actions: [
          { do: "Only your dev store: nothing to choose yet. Good for building and testing." },
          {
            do: "One merchant's store (or several in one Plus organization): custom distribution. No review; you send the merchant an install link.",
          },
          {
            do: "Many merchants' stores: public distribution. Shopify reviews the app first, listed on the App Store or not.",
          },
        ],
        pitfalls: [
          {
            what: "You chose custom distribution and later want many stores.",
            fix: "The distribution method can't be changed: create a separate production app and choose public distribution on it.",
            claimIds: ["s-distribution-permanent"],
          },
        ],
        claims: [copy("s-custom-no-approval"), copy("s-public-needs-approval"), copy("s-distribution-permanent")],
      },
      {
        id: "scopes",
        short: "Scopes",
        owner: "done-for-you",
        effort: "none",
        title: "Pick the scopes your agent needs",
        why: "Merchants see them on the Install screen; orders and customers count as protected customer data for public apps.",
        ownerWhy: "Tick them in the questions at the top; the code and form values use them.",
        time: { activeMin: [1, 2], basis: "Estimate: ticking options in this guide." },
        actions: [
          { do: "Your selection: {{scopeList}}. Write access includes read access, so don't list both." },
          { do: "Merchants can change scopes during install: check the granted scopes before storing a token." },
        ],
        claims: [copy("s-scope-list"), copy("s-check-granted-scopes")],
      },
    ],
  },
  {
    id: "setup",
    kind: "core",
    title: "Set up your Partner account, dev store and app",
    summary:
      "About 10 minutes. You create the Partner organization (your address and Shopify's agreement); your agent creates the dev store and the app.",
    steps: [
      {
        id: "partner",
        short: "Partner org",
        owner: "you-only",
        effort: "medium",
        title: "Create a Shopify Partner organization",
        why: "A plain Shopify login can't open the Dev Dashboard; apps and dev stores belong to a Partner organization.",
        ownerWhy: "Your business address, phone number and the Partner Program Agreement are yours.",
        time: measured(3, 6, "about 5 minutes from the 401 page to the Dev Dashboard (LSH1, LSH2)"),
        actions: [
          {
            do: "Sign in at dev.shopify.com. If you see “401: Unauthorized”, click Create a new Partner organization and choose your account.",
            url: "https://dev.shopify.com/dashboard",
          },
          {
            do: "Answer the three screens: main focus (Build apps), business location, and business contact information. The business name is what merchants see.",
          },
          {
            do: "Tick “I have read and agree to the Partner Program Agreement” and click Create partner organization.",
            expect: "The Dev Dashboard's Home, with Create an app and Create a store.",
          },
        ],
        media: [
          media(
            "lsh-401.png",
            "LSH1",
            "The Dev Dashboard's 401: Unauthorized page with a link to Create a new Partner organization",
            "What a Shopify login without a Partner organization sees.",
          ),
          media(
            "lsh-partner-form.png",
            "LSH2",
            "The Partner sign-up's business contact form: business name, job title, address, phone, and the Partner Program Agreement",
            "It asks for a business address and phone number. (Email blurred.)",
          ),
        ],
        pitfalls: [
          {
            what: "The Dev Dashboard says your account isn't linked to any stores or organizations.",
            error: "401: Unauthorized",
            fix: "Create a Partner organization from the link on that page, or accept an invitation to an existing one.",
            claimIds: ["lab-401"],
          },
          {
            what: "You're in someone else's Partner organization and can't create apps or stores.",
            fix: "Ask its owner for the Build and manage apps and Development stores permissions.",
            claimIds: ["s-partner-permissions"],
          },
        ],
        claims: [
          lab(
            "lab-401",
            "Signing in to the Dev Dashboard without a Partner organization showed 401: Unauthorized, saying the account isn't linked to any stores or organizations, with a link to create a Partner organization.",
            "isn't linked to any Shopify stores or organizations with access to the Dev Dashboard",
            "lsh1",
          ),
          lab(
            "lab-partner-form",
            "Creating a Partner organization asked for a main focus, business location, business name, job title, address, city, postal code and phone number, and the Partner Program Agreement; it went straight to the Dev Dashboard with no fee or email check.",
            "I have read and agree to the Partner Program Agreement",
            "lsh2",
          ),
          copy("s-partner-permissions"),
        ],
      },
      {
        id: "store",
        short: "Dev store",
        owner: "your-agent",
        effort: "low",
        title: "Create a dev store to test on",
        why: "You install your app on a free dev store first, with no risk to a real merchant.",
        ownerWhy: "Form filling in your signed-in browser.",
        time: measured(1, 2, "about 1.5 minutes; the store was ready about 10 seconds after Create store (LSH3)"),
        actions: [
          {
            do: "Dev Dashboard › Home › Create a store. Choose Dev, a store name and any plan (test plans are free), then Create store.",
            expect: "The new store's admin opens. Its domain is the name with dashes, ending .myshopify.com.",
          },
          { do: "Put that domain in “Your dev store” at the top of this page: the code uses it." },
        ],
        agentTask: task(
          "In Shopify's Dev Dashboard (https://dev.shopify.com/dashboard), signed in as me, click Create a store. Choose Dev, name it “{{appName}} test store”, choose the Basic plan (free for dev stores), leave the other boxes unticked, and click Create store. Tell me the store's myshopify.com domain.",
        ),
        claims: [
          lab(
            "lab-dev-store",
            "Create a store offered Dev or Client transfer, a store name and a Shopify plan marked Test plan features for free; the dev store's admin opened about 10 seconds after Create store, with a myshopify.com domain made from its name.",
            "Test plan features for free",
            "lsh3",
          ),
          copy("s-dev-store"),
        ],
      },
      {
        id: "create",
        short: "Create app",
        owner: "your-agent",
        effort: "low",
        title: "Create the app and release its first version",
        why: "The app gives you a client ID and secret; its released version holds your redirect URL and scopes.",
        ownerWhy: "Form filling in your signed-in browser; no terms on this form.",
        time: measured(1, 2, "about 2 minutes including a rename (LSH4, LSH5)"),
        actions: [
          {
            do: "Dev Dashboard › Apps › Create app. Fill in the form.",
            values: [
              { field: "App name", value: "{{appName}}" },
              { field: "Embed app in Shopify admin", value: "untick" },
              { field: "Allowed redirection URL(s)", value: "{{redirectUri}}" },
              { field: "Scopes", value: "{{scopeList}}" },
            ],
          },
          {
            do: "Click Create app, then Release in the “Release version” dialog.",
            expect: "The Versions page lists your first version as Active.",
          },
          {
            do: "http://localhost redirect URLs are accepted for development. Later changes to URLs or scopes need a new version, released the same way.",
          },
        ],
        artifacts: ["config"],
        media: [
          media(
            "lsh-create.gif",
            "LSH4",
            "Recording: creating a dev store, then the app form, the name error, and Release version",
            "The dev store and the app took about 3.5 minutes with an agent driving. (Name blurred.)",
          ),
          media(
            "lsh-app-form.png",
            "LSH4",
            "The Create app form with Embed app unticked, a localhost redirect URL and the read_products scope",
            "Untick Embed app: your agent isn't an app inside the Shopify admin.",
          ),
        ],
        pitfalls: [
          {
            what: "The app name includes the word Shopify.",
            error: 'App name can\'t contain "Shopify"',
            fix: "Rename the app; Shopify reserves its own name.",
            claimIds: ["lab-name-rule"],
          },
          {
            what: "You changed the redirect URL or scopes but authorization still uses the old ones.",
            fix: "Create a new version with the change and release it.",
            claimIds: ["lab-release", "s-allowed-redirect"],
          },
        ],
        agentTask: task(
          "In Shopify's Dev Dashboard, Apps › Create app. App name “{{appName}}”; untick Embed app in Shopify admin; Allowed redirection URL(s) {{redirectUri}}; leave Use legacy install flow unticked; Scopes {{scopeList}}. Click Create app, then Release. Don't open Distribution, and don't click the eye or copy icons next to Client secret.",
        ),
        claims: [
          lab(
            "lab-app-form",
            "The Create app form had App name, App URL, Embed app in Shopify admin (ticked by default), Allowed redirection URL(s), Use legacy install flow, Scopes and a Webhooks API version; it accepted http://localhost:8787/oauth/callback.",
            "Embed app in Shopify admin",
            "lsh4",
          ),
          lab(
            "lab-name-rule",
            "Shopify refused an app name containing the word Shopify.",
            'App name can\'t contain "Shopify"',
            "lsh4",
          ),
          lab(
            "lab-release",
            "Create app opened a Release version dialog; after Release, the first version was listed as Active. No terms or review.",
            "Release version",
            "lsh5",
          ),
          copy("s-allowed-redirect"),
        ],
      },
      {
        id: "secret",
        short: "Client secret",
        owner: "you-only",
        effort: "low",
        title: "Copy the client ID and secret",
        why: "Your server exchanges codes with them and checks Shopify's signature on each callback with the secret.",
        ownerWhy: "A secret: keep it away from agents that read the page.",
        time: measured(1, 2, "about 2 minutes, including saving the secret to a local .env file (LSH6)"),
        actions: [
          {
            do: "On the app's Overview, Credentials card, use the copy icons: Client ID as SHOPIFY_CLIENT_ID, Client secret as SHOPIFY_CLIENT_SECRET, in your secret store or a local .env file. The copy icon copies the secret without showing it. Never commit it.",
          },
        ],
        claims: [
          lab(
            "lab-credentials",
            "The app's Overview had Installs, Credentials (Client ID, and a masked Client secret with a copy button that copies it without showing it), Distribution and Versions cards.",
            "The copy button copies the secret while it stays masked",
            "lsh6",
          ),
        ],
      },
    ],
  },
  {
    id: "connect",
    kind: "core",
    title: "Install on your dev store",
    summary: "Run the generated code, install the app as a merchant would, and see the first API call succeed.",
    steps: [
      {
        id: "code",
        short: "Generate code",
        owner: "done-for-you",
        effort: "none",
        title: "Get the OAuth code for your stack",
        why: "The authorize URL, Shopify's callback checks, the token exchange with expiring tokens, a refresh and a first GraphQL call, filled with your details.",
        ownerWhy: "Generated here from your details; no packages to install.",
        time: { activeMin: [5, 10], basis: "Estimate: copy, set two environment variables, run." },
        actions: [
          {
            do: "Pick a language below, save the file, set SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET, and run it.",
          },
          {
            do: "The code checks three things before using a callback: the state, Shopify's HMAC signature, and that shop is your store. Keep all three in production.",
          },
        ],
        artifacts: ["code"],
        claims: [copy("s-token-exchange-call"), copy("s-callback-checks"), copy("s-hmac-verify")],
      },
      {
        id: "install",
        short: "Install",
        owner: "you-only",
        effort: "low",
        title: "Click Install on your store's Install app screen",
        why: "This is what merchants see. Installing is the consent.",
        ownerWhy: "Consent is always the merchant's own click.",
        time: measured(
          1,
          4,
          "about 3.5 minutes the first time, including finding the right tab; seconds when already installed (LSH7, LSH8)",
        ),
        actions: [
          {
            do: "Open the URL the code prints. The store admin shows “Install app”, your app and Partner organization, and “This app needs access to:”. Click Install.",
            expect: "The browser shows “Connected” and the terminal prints the token exchange and the first call.",
          },
          {
            do: "Shopify adds “View staff and contributor data · Store owner” to the list, even with only product scopes.",
          },
          { do: "Once installed, later authorizations skip this screen and return straight to your redirect URI." },
        ],
        media: [
          media(
            "lsh-install.png",
            "LSH7",
            "Shopify's Install app screen: View staff and contributor data, Store owner; View store data, Products; Cancel and Install",
            "What merchants see. No distribution method is needed to install on your own dev store.",
          ),
          media(
            "lsh-redirect-error.png",
            "LSH11",
            "Shopify's error page: Oops, something went wrong; Oauth error invalid_request: The redirect_uri is not whitelisted",
            "What merchants see if your code sends a redirect URI the released version doesn't list.",
          ),
        ],
        pitfalls: [
          {
            what: "The redirect URI isn't an allowed redirection URL on the app's active version.",
            error: "Oauth error invalid_request: The redirect_uri is not whitelisted",
            fix: "Add the exact URI to Allowed redirection URL(s) in a new version and release it.",
            claimIds: ["lab-redirect-error", "b-redirect-allowlist"],
          },
          {
            what: "The merchant clicked Cancel. Shopify keeps them in the admin and sends nothing to your app.",
            fix: "Don't wait for an error callback: show a “Try again” link on your side if no callback arrives.",
            claimIds: ["lab-cancel"],
          },
        ],
        claims: [
          lab(
            "lab-install-screen",
            "The authorize URL opened the store admin's Install app screen, listing View staff and contributor data (Store owner) and View store data (Products) for the read_products scope, with Cancel and Install; no distribution method was needed for the organization's own dev store.",
            "View staff and contributor data · Store owner",
            "lsh7",
          ),
          lab(
            "lab-skip-install",
            "Once the app was installed, a new authorization skipped the Install screen and redirected straight back with a code.",
            "this time Shopify skipped the Install screen",
            "lsh8",
          ),
          lab(
            "lab-cancel",
            "Clicking Cancel showed Installation canceled in the admin and sent nothing to the redirect URI.",
            "Cancel never reaches the app",
            "lsh13",
          ),
          lab(
            "lab-redirect-error",
            "Authorizing with a redirect URI the app doesn't allow showed Oauth error invalid_request: The redirect_uri is not whitelisted.",
            "The redirect_uri is not whitelisted",
            "lsh11",
          ),
          copy("s-see-testing"),
          copy("b-redirect-allowlist"),
        ],
      },
      {
        id: "first-call",
        short: "Tokens + first call",
        owner: "done-for-you",
        effort: "none",
        title: "Exchange the code for an expiring token, refresh, and make the first API call",
        why: "New apps only get Admin API access with expiring tokens, which come with a refresh token.",
        ownerWhy: "The generated code does it.",
        time: measured(0, 1, "seconds, in the same run as the install (LSH8)"),
        actions: [
          {
            do: "The code verifies the callback, exchanges the code with expiring=1, refreshes once and asks GraphQL for the shop's name.",
            expect:
              "1. Code exchanged, scopes granted; refresh token received. 2. New access token expires in about 3600 s. 3. Shopify GraphQL: 200 with your store's name.",
          },
          { do: "Store the access token, refresh token and shop for each store, encrypted." },
        ],
        pitfalls: [
          {
            what: "The code exchange left out expiring=1, so the token has no refresh token and the API refuses it.",
            error: "Non-expiring access tokens are no longer accepted for the Admin API.",
            fix: "Send expiring=1 in the code exchange (the generated code does), and refresh with the refresh token.",
            claimIds: ["lab-non-expiring", "s-token-lifetimes"],
            blocker: true,
          },
          {
            what: "A callback failed Shopify's signature check.",
            error: "hmac mismatch: ignore this callback",
            fix: "Ignore it. If every callback fails, check SHOPIFY_CLIENT_SECRET and that you sign every parameter except hmac, host included, sorted.",
            claimIds: ["lab-forged", "lab-host-param"],
          },
          {
            what: "The token request was rejected, and the response is an HTML page.",
            error: "Missing or invalid client secret",
            fix: "Send Accept: application/json to get a JSON error. Check the client secret; codes work once.",
            claimIds: ["lab-token-errors"],
          },
        ],
        claims: [
          lab(
            "lab-code-works",
            "The generated TypeScript and Python code, run unchanged, verified the callback, exchanged the code with expiring=1, received a refresh token, refreshed to a token expiring in 3599 seconds, and got 200 from the GraphQL Admin API.",
            "New access token expires in 3599 s",
            "lsh8",
          ),
          lab(
            "lab-host-param",
            "The callback also carried a host parameter, which the HMAC covers.",
            "which the docs' example omits",
            "lsh8",
          ),
          lab(
            "lab-non-expiring",
            "Without expiring=1 the exchange returned a token with no refresh token, and the first API call got HTTP 403: Non-expiring access tokens are no longer accepted for the Admin API.",
            "Non-expiring access tokens are no longer accepted for the Admin API.",
            "lsh9",
          ),
          lab(
            "lab-token-errors",
            "Token errors came back as HTML pages: a used or made-up code and a wrong secret gave HTTP 400 invalid_request, a made-up refresh token HTTP 401 invalid_grant; with Accept: application/json they came back as JSON.",
            "Missing or invalid client secret",
            "lsh10",
          ),
          lab(
            "lab-forged",
            "A callback with the right state but a made-up hmac was rejected by the generated code.",
            "hmac mismatch: ignore this callback",
            "lsh12",
          ),
          copy("s-token-lifetimes"),
        ],
      },
    ],
  },
  {
    id: "launch",
    kind: "launch",
    title: "Install on merchants' stores",
    summary:
      "Custom distribution: an install link, no review. Public distribution: App Store registration and Shopify's review, usually weeks.",
    steps: [
      {
        id: "custom-link",
        short: "Install link",
        owner: "you-only",
        effort: "low",
        title: "Choose custom distribution and generate an install link",
        why: "A merchant's store outside your organization can only install the app through a link you generate.",
        ownerWhy: "The distribution method can't be changed: your decision.",
        when: ONE,
        time: {
          activeMin: [5, 10],
          basis: "Estimate: a few fields in the Dev Dashboard (not tested: no merchant store).",
        },
        actions: [
          {
            do: "On the app's Overview, open Distribution, choose Custom distribution, enter the store's myshopify.com domain and click Generate link.",
          },
          {
            do: "For several stores in one Plus organization, tick “Allow multi-store installs for one Plus organization”.",
          },
          { do: "Send the store owner the note below with the link." },
        ],
        artifacts: ["merchant-note"],
        pitfalls: [
          {
            what: "The merchant's store doesn't appear in the Dev Dashboard's install picker.",
            fix: "The picker only lists stores in your organization: use custom distribution and an install link.",
            claimIds: ["b-other-org"],
          },
        ],
        claims: [
          copy("s-install-link"),
          copy("b-distribution-locked"),
          copy("s-multistore-checkbox"),
          copy("b-other-org"),
        ],
      },
      {
        id: "merchant",
        short: "Merchant installs",
        owner: "customer-admin",
        effort: "low",
        title: "The store owner opens the link and installs",
        why: "Only someone with app permissions on the store can install it.",
        ownerWhy: "It's the merchant's store.",
        when: ONE,
        time: {
          activeMin: [2, 5],
          waitDays: [0, 3],
          basis: "Estimate: the install itself took seconds on the dev store (LSH7); the wait depends on the merchant.",
        },
        actions: [
          {
            do: "The merchant opens the link, checks “This app needs access to:” and clicks Install. Your redirect URI gets the code as on the dev store.",
          },
        ],
        claims: [copy("b-admin-custom-install")],
      },
      {
        id: "app-store",
        short: "App Store setup",
        owner: "you-only",
        effort: "high",
        title: "Register for the App Store and submit the listing",
        why: "Public distribution needs Shopify's approval, even if the app is unlisted.",
        ownerWhy: "A fee, a listing and a review submission are yours.",
        when: MANY,
        time: { activeMin: [240, 600], basis: "Estimate: listing, screencast and test instructions." },
        actions: [
          {
            do: "Register for the Shopify App Store (a one-time fee) and choose Public distribution on the production app.",
          },
          {
            do: "Create the listing, with a screencast of onboarding and clear test instructions for the reviewer, and submit it.",
          },
          { do: "Public apps must also sync certain data with Shopify." },
        ],
        claims: [copy("s-app-store-fee"), copy("s-cl-listing"), copy("s-cl-screencast"), copy("s-must-sync")],
      },
      {
        id: "pcd",
        short: "Customer data",
        owner: "you-only",
        effort: "medium",
        title: "Request access to protected customer data",
        why: "Orders and customers include names, emails and addresses; a public app needs Shopify's approval to read them.",
        ownerWhy: "You describe and justify your data use.",
        when: CUSTOMER_DATA,
        time: { activeMin: [30, 60], basis: "Estimate: no source gives a time." },
        actions: [
          {
            do: "In the Dev Dashboard, request protected customer data access, and the specific fields (name, email, address, phone) your agent needs.",
          },
          { do: "Request only what the agent uses: broad requests reportedly slow the review." },
        ],
        claims: [copy("s-protected-data"), copy("s-cl-pcd"), copy("s-broad-scopes-slow")],
      },
      {
        id: "review",
        short: "App review",
        owner: "provider",
        effort: "none",
        title: "Wait for Shopify's app review",
        why: "Until the review passes, the app can't be installed on other merchants' stores.",
        ownerWhy: "Shopify's review team decides.",
        when: MANY,
        time: {
          activeMin: [0, 0],
          waitDays: [14, 45],
          basis:
            "Reported, not stated by Shopify: about 2 weeks to 6 weeks or more (forum reports, February to April 2026).",
        },
        actions: [
          { do: "The status goes Draft, Submitted, Reviewed, then Published. Unlisted apps aren't reviewed faster." },
        ],
        pitfalls: [
          {
            what: "The review was rejected.",
            fix: "Fix the issues raised; common ones are billing outside Shopify's Billing API, a missing screencast, and reviewers not following your test instructions.",
            claimIds: ["s-rejection-reasons"],
          },
        ],
        claims: [
          copy("s-status-flow"),
          copy("s-est-review"),
          copy("s-unlisted-no-faster"),
          copy("s-rejection-reasons"),
          copy("s-audit"),
        ],
      },
    ],
  },
  {
    id: "ongoing",
    kind: "ongoing",
    title: "Run it in production",
    summary: "Refresh tokens every hour, and send merchants back through install when scopes change.",
    steps: [
      {
        id: "tokens",
        short: "Token upkeep",
        owner: "your-agent",
        effort: "low",
        title: "Refresh tokens before they expire, and save the new pair",
        why: "Access tokens last an hour; a refresh returns a new access token and a new refresh token.",
        ownerWhy: "Your coding agent writes this into your app.",
        time: { activeMin: [30, 60], basis: "Estimate: one-off code in your app." },
        actions: [
          {
            do: "Refresh with grant_type refresh_token at the store's access_token endpoint, and store both new tokens.",
          },
          {
            do: "A 401 means the token expired; ACCESS_DENIED means a missing scope. Rotating the client secret invalidates every store's tokens.",
          },
        ],
        claims: [copy("s-reauth-triggers"), copy("s-request-fail"), copy("s-aa-secret")],
      },
      {
        id: "changes",
        short: "Scopes + uninstalls",
        owner: "you-only",
        effort: "low",
        title: "Handle new scopes and uninstalls",
        why: "New scopes need the merchant's approval again; an uninstall ends access.",
        ownerWhy: "Your product's wording and timing.",
        time: { activeMin: [15, 30], basis: "Estimate: a webhook handler and a re-authorization prompt in your app." },
        actions: [
          {
            do: "To add scopes, release a version with them and send the merchant through the authorize URL again with the full list.",
          },
          {
            do: "Merchants uninstall under Settings › Apps (Shopify asks them for a reason). Deleting the app in the Dev Dashboard can't be undone.",
          },
        ],
        claims: [
          copy("s-aa-scopes"),
          copy("s-see-reauth"),
          lab(
            "lab-delete",
            "Uninstalling asked the merchant for a reason and warned that the app's data is deleted; deleting the app in the Dev Dashboard warned it will be permanently deleted from Shopify.",
            "will be permanently deleted from Shopify",
            "lsh14",
          ),
        ],
      },
    ],
  },
];

const guide = {
  schemaVersion: "lab-2",
  slug: "shopify",
  product: "Shopify Admin API",
  provider: "Shopify",
  lastReviewed: D,
  headline: "Let merchants connect their Shopify store to your app",
  tagline:
    "Create a Shopify app, install it on a free dev store, make your first API call, and get it onto merchants' stores.",
  intro:
    "You need a Shopify login; the guide creates the Partner organization and a dev store with you. Answer the two questions below and the page keeps only the steps you need, each with what to click, what you should see, and the fix if you don't.",
  testedHandsOn: true,
  prerequisites: [
    {
      id: "login",
      need: "A Shopify login",
      why: "You create a Partner organization with it; it needs a business address and phone number.",
      stepId: "partner",
    },
    {
      id: "server",
      need: "A server URL for the OAuth callback",
      why: "Shopify redirects merchants there with the code.",
      stepId: "create",
    },
    {
      id: "merchant",
      need: "The merchant's myshopify.com domain",
      why: "The install link is made for one store.",
      when: ONE,
      stepId: "custom-link",
    },
    {
      id: "fee",
      need: "The one-time App Store registration fee",
      why: "Public distribution requires registering for the Shopify App Store.",
      when: MANY,
      stepId: "app-store",
    },
  ],
  questions: [
    {
      id: "stores",
      label: "Which stores will install it?",
      kind: "single",
      options: [
        { value: "dev", label: "Only my dev store, for now" },
        { value: "one", label: "One merchant's store (custom distribution)" },
        { value: "many", label: "Many merchants' stores (public distribution)" },
      ],
      default: ["one"],
    },
    {
      id: "scopes",
      label: "What does your agent need?",
      hint: "Each choice is an OAuth access scope your app asks for. Pick the fewest you need: protected customer data adds a review.",
      link: { label: "All Shopify access scopes", url: "https://shopify.dev/docs/api/usage/access-scopes" },
      kind: "multi",
      options: [
        ["read_products", "Read products"],
        ["write_products", "Create and edit products"],
        ["read_inventory", "Read inventory"],
        ["read_orders", "Read orders (protected customer data)"],
        ["read_customers", "Read customers (protected customer data)"],
      ].map(([value, label]) => ({ value, label, detail: value })),
      default: ["read_products"],
    },
  ],
  scopeQuestion: "scopes",
  invalid: [],
  launch: {
    noneWhen: { stores: ["dev", "one"] },
    none: { value: "No review", note: "Dev stores and custom distribution need no Shopify approval" },
    as: { question: "stores", labels: { many: "on many merchants' stores" } },
  },
  fields: [
    { id: "appName", label: "App name (it can't contain “Shopify”)", default: "Acme Agent" },
    {
      id: "shop",
      label: "Your dev store (its myshopify.com domain)",
      default: "acme-agent-test-store.myshopify.com",
      placeholder: "your-store.myshopify.com",
    },
    { id: "domain", label: "Your domain", default: "acme-agent.example", placeholder: "example.com" },
    {
      id: "redirectUri",
      label: "Redirect URI (where Shopify sends merchants back to your app)",
      default: "http://localhost:8787/oauth/callback",
    },
    {
      id: "purpose",
      label: "What your agent does in the store (one sentence, after the app name)",
      default: "keeps product descriptions up to date",
      wide: true,
    },
  ],
  oauth: {
    authorize: "https://{{shop}}/admin/oauth/authorize",
    token: "https://{{shop}}/admin/oauth/access_token",
    envPrefix: "SHOPIFY",
    filename: "shopify-oauth",
    scopeSeparator: ",",
    pkce: false,
    tokenFormat: "json",
    tokenAcceptJson: true,
    tokenParams: { expiring: "1" },
    callbackHmac: true,
    callbackShop: true,
    redirectLabel: "an allowed redirection URL on the app's active version",
    firstCall: {
      method: "POST",
      url: "https://{{shop}}/admin/api/2026-10/graphql.json",
      label: "Shopify GraphQL shop { name }",
      authHeader: "X-Shopify-Access-Token",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "{ shop { name myshopifyDomain } }" }),
      fields: ["data.shop.name", "data.shop.myshopifyDomain"],
    },
  },
  drafts: DRAFTS,
  phases,
};

// Where each step happens, and where to ask Shopify (checked on Shopify's pages, 2026-12-07).
const dash = { label: "Open the Dev Dashboard", url: "https://dev.shopify.com/dashboard" };
markNotTried(phases, {
  "custom-link":
    "Not done in our run: it needs a merchant store outside our Partner organisation. From Shopify's docs.",
  "app-store": "We never submit apps for review, so this comes from Shopify's docs and developer reports.",
  pcd: "We never submit apps for review, so this comes from Shopify's docs and developer reports.",
  review: "We never submit apps for review, so this comes from Shopify's docs and developer reports.",
});
addLinks(phases, {
  store: [dash],
  create: [dash],
  secret: [dash],
  "custom-link": [dash],
  "app-store": [dash],
  pcd: [dash],
});
guide.contact = {
  note: "Shopify's app review talks to you by email: you get an email when the app is submitted, paused or reviewed, and when a reviewer needs changes you reply to that email to continue. For anything else:",
  channels: [
    {
      label: "Shopify Developer Community Forums",
      url: "https://community.shopify.dev",
      use: "Questions to other app developers; Shopify staff answer there too.",
    },
    {
      label: "About the app review process",
      url: "https://shopify.dev/docs/apps/launch/app-store-review/review-process",
      use: "What each review status means and what Shopify emails you at each one.",
    },
    {
      label: "Dev Dashboard",
      url: "https://dev.shopify.com/dashboard",
      use: "Where you manage the app and its App Store submission.",
    },
  ],
};

write(guide);
