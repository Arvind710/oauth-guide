/**
 * Golden fixtures for schema, rule and renderer tests (M2). The providers are
 * fictional and every URL is on example.com: these are test data, not claims
 * about any real provider. Derived fields (difficulty, Do this next) are
 * computed with the real rules, so the fixtures stay valid as rules evolve
 * only if the rules still accept them.
 */
import { computeDifficulty } from "@/lib/rules/difficulty";
import { doThisNextByState } from "@/lib/rules/do-this-next";
import type { Claim, Guide, StageFacts, StageVerdict } from "@/lib/schema/guide";

const DOCS = "https://developers.example.com";
const DATE = "2026-12-05";

export function claim(id: string, text: string, overrides: Partial<Claim> = {}): Claim {
  return {
    id,
    text,
    tag: "S",
    sources: [
      {
        url: `${DOCS}/docs/${id.split(".")[0]}`,
        title: "Example developer docs",
        retrievedAt: DATE,
        quote: text.slice(0, 120),
      },
    ],
    lastChecked: DATE,
    check: { status: "confirmed" },
    ...overrides,
  };
}

const facts = (overrides: Partial<StageFacts> = {}): StageFacts => ({
  reviewRequired: false,
  securityAssessment: false,
  anyFee: false,
  oneOffCostUsd: 0,
  prerequisites: [],
  endUserWarning: false,
  ineligibleAccountTypes: [],
  claimIds: [],
  ...overrides,
});

type VerdictDraft = Omit<StageVerdict, "difficulty" | "difficultyReason">;

function finalise(
  guide: Omit<Guide, "sections"> & {
    sections: Omit<Guide["sections"], "verdict"> & { verdict: { byStage: VerdictDraft[] } };
  },
): Guide {
  const byStage: StageVerdict[] = guide.sections.verdict.byStage.map((v) => {
    const d = computeDifficulty({ facts: v.facts, wait: v.wait, accountType: guide.inputs.accountType });
    return { ...v, difficulty: d.level, difficultyReason: d.reason };
  });
  const draft = {
    ...guide,
    sections: { ...guide.sections, verdict: { byStage, doThisNext: { byState: {}, default: "placeholder" } } },
  } as Guide;
  draft.sections.verdict.doThisNext = doThisNextByState(draft);
  return draft;
}

const meta = (reviewed: boolean): Guide["meta"] => ({
  generatedAt: `${DATE}T10:00:00.000Z`,
  models: { draft: "claude-sonnet-5-5", selfcheck: "claude-opus-5-5" },
  stageTimingsMs: { resolve: 8000, research: 47000, draft: 29000, selfcheck: 22000 },
  tokens: { input: 150000, output: 10000 },
  sourcesRead: 9,
  partial: false,
  ...(reviewed ? { reviewedBy: "human" as const } : {}),
});

/** P1: self-serve app, no review at any stage. */
export function p1Guide(): Guide {
  const verdict = (stage: "testing" | "private" | "public", prereq = false): VerdictDraft => ({
    stage,
    facts: facts({
      prerequisites: prereq ? [{ kind: "off_console", claimId: "public.prereq.homepage" }] : [],
      claimIds: [`${stage}.review`],
    }),
    reviewRequired: claim(`${stage}.review`, "No review is required before other users can authorise the app."),
    trigger: claim(`${stage}.trigger`, "Applies as soon as the app is registered.", { tag: "I", sources: [] }),
    effort: claim(`${stage}.effort`, "Registration takes about 5 minutes in the console.", {
      basis: "Fixture hands-on log",
      tag: "T",
    }),
    wait: {
      claim: claim(`${stage}.wait`, "There is no wait: credentials are issued immediately."),
      highDays: 0,
      lowDays: 0,
      unknown: false,
    },
    cost: { oneOff: claim(`${stage}.cost`, "Registering an app is free.") },
  });

  return finalise({
    schemaVersion: 1,
    slug: "fixture-notes",
    version: "01KBQ8Z5V2J9W4XG7T3M6N0PRS",
    origin: "library",
    resolved: {
      product: "Fixture Notes",
      provider: "Example Notes Inc.",
      devDomain: "developers.example.com",
      authType: "oauth2",
      alternatives: [],
    },
    inputs: { assumedDefaults: ["audience: public", "use case: typical agent use"] },
    pattern: "P1",
    sections: {
      followUps: [],
      verdict: { byStage: [verdict("testing"), verdict("private"), verdict("public", true)] },
      needOwnApp: {
        managedAvailable: false,
        snapshotDate: DATE,
        claims: [
          claim("needown.none", "No managed app is available, so you register your own.", { tag: "I", sources: [] }),
        ],
      },
      scopes: {
        tiers: [
          { scope: "notes.read", tier: "basic", claim: claim("scopes.read", "Read access needs no extra approval.") },
        ],
        options: [],
      },
      startNow: [],
      steps: [
        {
          id: "s-register",
          stage: "testing",
          journeyState: "S4",
          title: "Register the integration",
          owner: "developer",
          claims: [claim("steps.register", "Create the integration in the developer console and set it to public.")],
          officialLink: `${DOCS}/docs/steps`,
        },
        {
          id: "s-config",
          stage: "testing",
          journeyState: "S4",
          title: "Add the redirect URI to the auth config",
          owner: "agent",
          claims: [claim("steps.redirect", "Paste the redirect URI into the integration's OAuth settings.")],
        },
        {
          id: "s-homepage",
          stage: "public",
          journeyState: "S7",
          title: "Publish a homepage",
          owner: "developer",
          claims: [claim("public.prereq.homepage", "A public homepage URL is required before distribution.")],
        },
      ],
      afterApproval: [],
      usersSee: {
        byStage: [
          {
            stage: "testing",
            claims: [claim("users.consent", "Users see a consent screen listing the pages they share.")],
          },
        ],
        briefingNote: "You'll be asked which pages to share. Pick only the pages the assistant needs.",
      },
      blockers: [
        {
          title: "Redirect URI mismatch",
          journeyState: "S5",
          cause: claim(
            "blockers.redirect",
            "The authorisation fails when the redirect URI differs from the registered one.",
            {
              errorStrings: ["redirect_uri_mismatch"],
            },
          ),
          recovery: [claim("blockers.redirect.fix", "Register the exact redirect URI shown in the auth config.")],
        },
      ],
      adminKit: { when: [], note: "" },
      composio: {
        claims: [claim("composio.authconfig", "Create an auth config with your client ID and secret.")],
        callbackUri: claim("composio.callback", "Use the callback URI shown in your auth config."),
      },
      evidence: { conflicts: [], corrections: [], unknowns: [] },
    },
    probes: [],
    meta: meta(true),
  });
}

/** P3: works in testing; private is blocked for personal accounts; public needs review and a security assessment. */
export function p3Guide(): Guide {
  return finalise({
    schemaVersion: 1,
    slug: "fixture-mail",
    version: "01KBQ8Z5V2J9W4XG7T3M6N0PRT",
    origin: "live",
    resolved: {
      product: "Fixture Mail",
      provider: "Example Cloud",
      devDomain: "developers.example.com",
      authType: "oauth2",
      assumption: "Fixture Mail API (developers.example.com)",
      alternatives: [{ label: "Fixture Drive", query: "fixture drive" }],
    },
    inputs: { audience: "public", accountType: "personal", dataOnServers: true, assumedDefaults: [] },
    pattern: "P3",
    providerPathRef: "example-cloud@2026-12-05",
    sections: {
      followUps: [],
      verdict: {
        byStage: [
          {
            stage: "testing",
            facts: facts({ endUserWarning: true, claimIds: ["testing.review", "users.warning"] }),
            reviewRequired: claim(
              "testing.review",
              "No verification is required while only listed test users connect.",
            ),
            trigger: claim("testing.trigger", "Applies while every user is on the test-user list.", { tag: "T" }),
            effort: claim("testing.effort", "Setup takes about 30 minutes.", {
              basis: "Fixture hands-on log",
              tag: "T",
            }),
            wait: { claim: claim("testing.wait", "There is no wait for testing."), highDays: 0, unknown: false },
            cost: { oneOff: claim("testing.cost", "Testing is free.") },
          },
          {
            stage: "private",
            facts: facts({
              ineligibleAccountTypes: ["personal"],
              prerequisites: [{ kind: "off_console", claimId: "private.prereq.org" }],
              claimIds: ["private.review", "private.prereq.org"],
            }),
            blockedWayOut: claim("private.wayout", "Create an organisation account, then register the app under it."),
            reviewRequired: claim("private.review", "No verification is required for users inside your organisation."),
            trigger: claim("private.prereq.org", "Internal apps are only available to organisation accounts."),
            effort: claim("private.effort", "Creating an organisation takes about an hour.", {
              basis: "Fixture hands-on log",
              tag: "T",
            }),
            wait: {
              claim: claim("private.wait", "No wait once the organisation exists."),
              highDays: 0,
              unknown: false,
            },
            cost: {
              oneOff: claim("private.cost", "Organisation accounts are paid; the price is not published.", {
                tag: "?",
                sources: [],
              }),
            },
          },
          {
            stage: "public",
            facts: facts({
              reviewRequired: true,
              securityAssessment: true,
              anyFee: true,
              oneOffCostUsd: null,
              prerequisites: [{ kind: "off_console", claimId: "public.prereq.policy" }],
              claimIds: ["public.review", "public.assessment"],
            }),
            reviewRequired: claim(
              "public.review",
              "Verification is required before users outside the test list can connect.",
            ),
            trigger: claim("public.trigger", "Starts the moment a user outside the test list tries to connect.", {
              tag: "T",
            }),
            effort: claim("public.effort", "Preparing the submission takes 1 to 2 days.", {
              basis: "Developer reports",
              tag: "R",
            }),
            wait: {
              claim: claim("public.wait", "Verification takes several weeks; no exact duration is published.", {
                tag: "?",
                sources: [],
              }),
              unknown: true,
            },
            cost: {
              oneOff: claim(
                "public.assessment",
                "Restricted scopes stored on your servers require a paid security assessment.",
              ),
              recurring: claim("public.assessment.renewal", "The assessment is repeated every 12 months.", {
                basis: "Provider policy page",
              }),
            },
          },
        ],
      },
      needOwnApp: {
        managedAvailable: true,
        snapshotDate: DATE,
        claims: [
          claim("needown.managed", "A managed app exists for prototypes; production use needs your own app.", {
            tag: "I",
            sources: [],
          }),
        ],
      },
      scopes: {
        tiers: [
          {
            scope: "mail.send",
            tier: "sensitive",
            claim: claim("scopes.send", "Sending mail is a sensitive scope.", { tag: "T" }),
          },
          {
            scope: "mail.read",
            tier: "restricted",
            claim: claim("scopes.read", "Reading mail is a restricted scope.", { tag: "T" }),
          },
        ],
        options: [
          {
            title: "Send-only",
            tradeoff: "Drops reading mail, which avoids the security assessment.",
            claims: [claim("options.sendonly", "Apps without restricted scopes skip the security assessment.")],
          },
        ],
      },
      startNow: [
        {
          id: "n-policy",
          item: "Publish a privacy policy on your own domain",
          owner: "developer",
          leadTime: claim("startnow.policy", "Usually takes 1 to 2 days to draft and publish.", {
            tag: "I",
            sources: [],
            basis: "Typical effort",
          }),
          claims: [],
        },
        {
          id: "n-assessor",
          item: "Contact a security assessor",
          owner: "developer",
          leadTime: claim("startnow.assessor", "Booking an assessor can take 3 to 6 weeks.", {
            tag: "R",
            basis: "Developer reports",
          }),
          claims: [],
        },
      ],
      steps: [
        {
          id: "s-project",
          stage: "testing",
          journeyState: "S4",
          title: "Create the cloud project and enable the mail API",
          owner: "agent",
          environment: "dev",
          claims: [claim("steps.enable", "The mail API must be enabled before the first request.", { tag: "T" })],
        },
        {
          id: "s-testers",
          stage: "testing",
          journeyState: "S5",
          title: "Add test users",
          owner: "developer",
          claims: [
            claim("steps.testers", "Only listed test users can connect while the app is in testing.", { tag: "T" }),
          ],
        },
        {
          id: "s-submit",
          stage: "public",
          journeyState: "S8",
          title: "Submit for verification",
          owner: "developer",
          environment: "prod",
          checklist: [
            {
              item: "Homepage on a verified domain",
              claim: claim("check.homepage", "The homepage must be on a domain you verified."),
            },
            {
              item: "Privacy policy on the same domain",
              claim: claim("public.prereq.policy", "The privacy policy must be on the same domain."),
            },
            { item: "Demo video", claim: claim("check.video", "A demo video showing each scope in use is required.") },
          ],
          claims: [],
        },
      ],
      afterApproval: [
        {
          obligation: "Renew the security assessment",
          recurrence: "yearly",
          claims: [claim("after.renewal", "Renewal is required to keep restricted scopes.")],
        },
      ],
      usersSee: {
        byStage: [
          {
            stage: "testing",
            claims: [
              claim("users.warning", "Test users see an unverified-app warning and must choose to continue.", {
                tag: "T",
              }),
              claim("users.tokenexpiry", "Test users' tokens expire after 7 days.", {
                basis: "Provider testing-mode page",
              }),
            ],
          },
        ],
        briefingNote: "You'll see a warning that the app isn't verified yet. That's expected during our pilot.",
      },
      blockers: [
        {
          title: "Non-test user blocked",
          journeyState: "S5",
          cause: claim("blockers.403", "Users outside the test list are refused while the app is in testing.", {
            tag: "T",
            errorStrings: ["Error 403: access_denied"],
          }),
          recovery: [
            claim("blockers.403.fix", "Add the user to the test list, or complete verification.", { tag: "T" }),
          ],
        },
        {
          title: "Personal account signs in to an organisation-only app",
          journeyState: "S11",
          cause: claim("blockers.account", "The sign-in fails when a personal account is used.", {
            tag: "T",
            errorStrings: ["AADSTS16000: SelectUserAccount - This is a test error message"],
          }),
          recovery: [claim("blockers.account.fix", "Sign in with an organisation account.", { tag: "I", sources: [] })],
        },
      ],
      adminKit: {
        when: [claim("admin.when", "Organisation admins can block apps that have not been verified.")],
        note: "Please allow the app so our team can connect their mailboxes.",
      },
      composio: {
        claims: [claim("composio.authconfig", "Create an auth config with your client ID and secret.")],
        callbackUri: claim("composio.callback", "The callback URI depends on the auth config version.", {
          tag: "?",
          sources: [],
        }),
      },
      evidence: {
        conflicts: [{ topic: "verification wait", claims: ["public.wait", "public.effort"] }],
        corrections: [
          {
            claimId: "scopes.read",
            before: "Reading mail is a sensitive scope.",
            after: "Reading mail is a restricted scope.",
            reason: "Console shows restricted",
          },
        ],
        unknowns: [{ topic: "verification wait", howToFindOut: "Ask in the provider's developer forum." }],
      },
    },
    probes: [
      {
        url: `${DOCS}/.well-known/openid-configuration`,
        at: `${DATE}T10:01:00.000Z`,
        status: 200,
        summary: "Discovery document lists S256 PKCE.",
      },
    ],
    meta: meta(false),
  });
}
