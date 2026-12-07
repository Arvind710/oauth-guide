import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ownerRules, pathFromAction, pathGrounded, toTimeline, urlGrounded } from "@/lib/agent/to-timeline";
import { codeArtifacts } from "@/lib/lab/templates";
import { ComposeOutputRecorded, type ComposeOutput } from "@/lib/agent/types";
import { STOP } from "@/lib/lab/stop";
import { draftOwner } from "@/lib/agent/owner-rule";
import { Guide } from "@/lib/schema/guide";
import { labGuideProblems } from "@/lib/schema/guide-v2";
import { STOP as BUILDER_STOP } from "../../scripts/lab/lib.mjs";

const sample = (slug: string) => Guide.parse(JSON.parse(readFileSync(`data/samples/${slug}.json`, "utf8")));
const steps = (t: NonNullable<ReturnType<typeof toTimeline>>) => t.phases.flatMap((p) => p.steps);

describe("toTimeline: code-only conversion (A37)", () => {
  for (const slug of ["github", "gmail"])
    it(`${slug}: a valid timeline guide, without Composio, marked as not tested`, () => {
      const t = toTimeline(sample(slug))!;
      expect(t).toBeTruthy();
      expect(labGuideProblems(t)).toEqual([]);
      expect(JSON.stringify(t)).not.toMatch(/composio/i);
      expect(t.testedHandsOn).toBe(false);
      expect(t.oauth).toBeUndefined(); // no compose, so no endpoints for code
      // Without compose nothing is sourced: every time is an estimate (ours, or measured elsewhere and said so).
      for (const s of steps(t))
        expect(s.time.basis).toMatch(/^Estimate(, not measured| from our measured runs|, as in our tested guides)/);
    });

  it("maps owners, keeps launch steps for launch audiences, and carries error strings into known problems", () => {
    const g = sample("github");
    const t = toTimeline(g)!;
    const all = steps(t);
    const OWNER = {
      agent: "your-agent",
      developer: "you-only",
      provider: "provider",
      customer_admin: "customer-admin",
    };
    for (const v1 of g.sections.steps) {
      const s = all.find((x) => x.id === v1.id);
      // Picking scopes is the page's (the scopes question), whoever the draft gave it to.
      // Console forms are your agent's (read-time rule), whoever the draft gave them to.
      if (s)
        expect(s.owner).toBe(
          /^Choose scopes/.test(v1.title)
            ? "done-for-you"
            : s.ownerWhy?.startsWith("A browser agent signed in")
              ? "your-agent"
              : OWNER[v1.owner],
        );
    }
    expect(all.find((x) => x.title === "Register a new OAuth app")?.owner).toBe("your-agent");
    for (const s of all.filter((x) => x.owner === "your-agent")) expect(s.agentTask).toContain(STOP);
    expect(t.phases.find((p) => p.id === "launch")?.steps.every((s) => s.when?.audience)).toBe(true);
    const errors = g.sections.blockers.flatMap((b) => b.cause.errorStrings);
    expect(all.flatMap((s) => s.pitfalls).some((p) => p.error && errors.includes(p.error))).toBe(true);
    // Each claim appears once across the guide, so the copilot's index is unambiguous.
    const ids = all.flatMap((s) => s.claims.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("returns null for a guide that isn't OAuth 2.0", () => {
    expect(toTimeline({ ...sample("github"), pattern: "NOT_OAUTH2" })).toBeNull();
  });

  it("the agent tasks' stop rule matches the library builders'", () => {
    expect(STOP).toBe(BUILDER_STOP);
  });
});

describe("toTimeline with compose", () => {
  const g = sample("github");
  const base: ComposeOutput = {
    headline: "Let your users connect their GitHub to your app",
    tagline: "Register an OAuth app and make your first call.",
    intro: "Researched from GitHub's docs, checked claim by claim, not tested by hand.",
    steps: [],
    oauth: null,
    problems: [],
  };
  const kept = new Set(steps(toTimeline(g)!).map((s) => s.id));
  const reg = g.sections.steps.find((s) => s.stage === "testing" && s.claims.length > 0 && kept.has(s.id))!;
  const step = (over: Partial<ComposeOutput["steps"][number]>) => ({
    id: reg.id,
    short: "Register",
    why: "You need a client ID.",
    ownerWhy: null,
    actions: [{ do: "Open OAuth Apps and click New OAuth App", where: null, expect: "A client ID" }],
    minutesLow: 5,
    minutesHigh: 10,
    minutesClaimId: null,
    estimateNote: "a short web form",
    claimIds: [reg.claims[0].id, "made-up-id"],
    goTo: null,
    ...over,
  });

  it("uses compose's instructions; an uncited time stays an estimate; unknown claim IDs are dropped", () => {
    const t = toTimeline(g, { ...base, steps: [step({})] })!;
    const s = steps(t).find((x) => x.id === reg.id)!;
    expect(s.actions[0]).toMatchObject({ do: "Open OAuth Apps and click New OAuth App" });
    expect(s.actions[0].expect).toBeUndefined(); // not in the step's sources: dropped (g1)
    expect(s.time).toMatchObject({ activeMin: [5, 10], basis: "Estimate, not measured: a short web form." });
    expect(s.claims.map((c) => c.id)).not.toContain("made-up-id");
    expect(t.headline).toBe(base.headline);
  });

  it("a time is 'from the source' only when the cited claim states it", () => {
    const withTime = structuredClone(g);
    const r = withTime.sections.steps.find((s) => s.id === reg.id)!;
    r.claims[0] = { ...r.claims[0], text: "Registering takes 5 to 10 minutes." };
    const t = toTimeline(withTime, { ...base, steps: [step({ minutesClaimId: r.claims[0].id })] })!;
    expect(steps(t).find((x) => x.id === reg.id)!.time.basis).toMatch(/^From the source/);
  });

  const oauth = {
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    pkce: true,
    clientAuth: "body" as const,
    refresh: false,
    scopeSeparator: " " as const,
    firstCall: { method: "GET" as const, url: "https://api.github.com/user", label: "GET /user", fields: ["login"] },
    claimIds: [],
  };

  it("leaves code out when an endpoint isn't in the evidence", () => {
    // URLs no source can contain, so the test doesn't depend on what the recorded research found.
    const unseen = { ...oauth, authorize: "https://auth.example.invalid/authorize" };
    expect(toTimeline(g, { ...base, oauth: unseen })!.oauth).toBeUndefined();
  });

  it("generates code without a first call when only the endpoints are grounded", () => {
    const grounded = structuredClone(g);
    grounded.sections.steps[0].claims[0] = {
      ...grounded.sections.steps[0].claims[0],
      text: "Exchange the code at https://github.com/login/oauth/access_token.",
    };
    const t = toTimeline(grounded, {
      ...base,
      oauth: { ...oauth, firstCall: { ...oauth.firstCall, url: "https://api.example.invalid/me" } },
    })!;
    expect(t.oauth?.firstCall).toBeUndefined();
    const code = codeArtifacts(t, {
      values: { appName: "A", redirectUri: "http://localhost:8787/oauth/callback" },
      scopes: [],
    });
    expect(code.find((c) => c.lang === "ts")!.body).toContain("Your first API call goes here");
    expect(code.find((c) => c.lang === "python")!.body).toContain("Your first API call goes here");
  });

  it("generates code when the endpoints and the first call appear in the claims", () => {
    const grounded = structuredClone(g);
    grounded.sections.steps[0].claims[0] = {
      ...grounded.sections.steps[0].claims[0],
      text: "Exchange the code at https://github.com/login/oauth/access_token, then call https://api.github.com/user.",
    };
    const t = toTimeline(grounded, { ...base, oauth })!;
    expect(t.oauth).toMatchObject({ authorize: oauth.authorize, token: oauth.token, pkce: true });
    expect(steps(t).some((s) => s.artifacts.includes("code"))).toBe(true);
  });
});

describe("exact labels only from the sources (g1)", () => {
  const src =
    'Open Settings, then Developer settings, then OAuth Apps. Click "New OAuth App". The app page shows your Client ID.';
  it("keeps a console path whose every part is in the sources", async () => {
    const { pathGrounded, expectGrounded } = await import("@/lib/agent/to-timeline");
    expect(pathGrounded("Settings › Developer settings › OAuth Apps", src)).toBe(true);
    expect(pathGrounded("Settings › Applications › OAuth Apps", src)).toBe(false);
    expect(expectGrounded("The app page shows your Client ID", src)).toBe(true);
    expect(expectGrounded("A green banner says the app was created", src)).toBe(false);
  });
});

describe("generated slugs", () => {
  it("converts a guide whose slug has an underscore (microsoft_teams fell back to the earlier format)", () => {
    const g = structuredClone(sample("github"));
    g.slug = "microsoft_teams";
    const why: string[] = [];
    const t = toTimeline(g, undefined, why);
    expect(why).toEqual([]);
    expect(t?.slug).toBe("microsoft_teams");
  });
});

describe("MCP path (A40)", () => {
  it("carries the MCP probe into the timeline and the Markdown, only with self-registration", async () => {
    const { mcpPath } = await import("@/lib/lab/mcp");
    const { renderLabMarkdown } = await import("@/lib/lab/markdown");
    const g = structuredClone(sample("github"));
    g.probes.push({
      url: "https://mcp.example.com/.well-known/oauth-authorization-server",
      at: "2026-12-07T10:00:00.000Z",
      status: 200,
      summary: "MCP server uses OAuth.",
      mcp: {
        server: "https://mcp.example.com/mcp",
        registrationEndpoint: "https://mcp.example.com/register",
        pkce: ["S256"],
        scopes: [],
      },
    });
    const t = toTimeline(g)!;
    expect(t.mcp).toMatchObject({ server: "https://mcp.example.com/mcp", checkedOn: "2026-12-07" });
    expect(mcpPath(t)?.title).toBe("Your agent may not need its own OAuth app");
    expect(renderLabMarkdown(t, {}, {})).toContain("Your agent may not need its own OAuth app");
    g.probes.at(-1)!.mcp!.registrationEndpoint = null;
    expect(mcpPath(toTimeline(g)!)).toBeNull();
  });
});

describe("scope question", () => {
  it("labels scopes as tasks: compose's label when valid, else a readable scope", async () => {
    const { scopeLabel } = await import("@/lib/agent/to-timeline");
    expect(scopeLabel("https://www.googleapis.com/auth/gmail.readonly")).toBe("Gmail readonly");
    expect(scopeLabel("https://graph.microsoft.com/Mail.Read")).toBe("Mail read");
    expect(scopeLabel("Directory.ReadWrite.All")).toBe("Directory read write all");
    expect(scopeLabel("offline_access")).toBe("Offline access");

    const g = sample("github");
    const [first, second] = g.sections.scopes.tiers;
    const compose = {
      headline: "",
      tagline: "",
      intro: "",
      steps: [],
      oauth: null,
      problems: [],
      scopeTasks: [
        { scope: first.scope, task: "Read your repositories" },
        ...(second ? [{ scope: second.scope, task: `Use ${second.scope} 24 times` }] : []),
      ],
    };
    const q = toTimeline(g, compose)!.questions.find((x) => x.id === "scopes")!;
    expect(q.options[0]).toMatchObject({ label: "Read your repositories" });
    expect(q.options[0].detail).toContain(first.scope);
    if (second) expect(q.options[1].label).toBe(scopeLabel(second.scope)); // a number or the scope name: dropped
    expect(q.hint).toMatch(/OAuth scope/);
  });
});

describe("Console paths and links from compose (grounded only)", () => {
  it("reads a path from the instruction", () => {
    expect(
      pathFromAction("Click your profile picture, then click Settings, then Developer settings, then OAuth apps."),
    ).toBe("profile picture › Settings › Developer settings › OAuth apps");
    expect(pathFromAction('In "APIs & Services" › "Credentials", click "Create credentials".')).toBeNull();
    expect(pathFromAction("Register under your personal account or under an organization.")).toBeNull();
  });

  it("keeps a derived path only if every part is in the sources", () => {
    const src =
      "In the upper-right corner of any page, click your profile picture, then click Settings. Click Developer settings. Click OAuth apps.";
    expect(pathGrounded(pathFromAction("Click Settings, then Developer settings, then OAuth apps.")!, src)).toBe(true);
    expect(pathGrounded(pathFromAction("Click Settings, then Billing, then Plans.")!, src)).toBe(false);
  });

  it("keeps a console URL only if a cited quote has it", () => {
    expect(
      urlGrounded(
        "https://github.com/settings/developers",
        'Go to https://github.com/settings/developers and click "New OAuth App".',
      ),
    ).toBe(true);
    expect(
      urlGrounded("https://github.com/settings/applications/new", "Go to https://github.com/settings/developers."),
    ).toBe(false);
    expect(urlGrounded("javascript:alert(1)", "javascript:alert(1)")).toBe(false);
  });
});

describe("Blockers and pitfalls in researched guides", () => {
  const g = Guide.parse(JSON.parse(readFileSync("data/samples/gmail.json", "utf8")));
  const base = { headline: "h", tagline: "t", intro: "i", steps: [], oauth: null };
  const pitfalls = (t: ReturnType<typeof toTimeline>) => t!.phases.flatMap((p) => p.steps.flatMap((s) => s.pitfalls));

  it("uses compose's call: a redirect mismatch is a pitfall, a review gate a blocker", () => {
    const titles = g.sections.blockers.map((b) => b.title);
    const t = toTimeline(g, {
      ...base,
      problems: titles.map((title) => ({ title, blocker: !/redirect|refresh token/i.test(title) })),
    });
    const byWhat = new Map(pitfalls(t).map((p) => [p.what, p.blocker]));
    expect(byWhat.get("Redirect URI mismatch")).toBe(false);
    expect(byWhat.get("Restricted scope blocked until verification and security assessment")).toBe(true);
    expect(t!.problemsSorted).toBe(true);
  });

  it("without compose's call, every known problem stays a blocker", () => {
    const t = toTimeline(g, { ...base, problems: [] });
    expect(pitfalls(t).every((p) => p.blocker)).toBe(true);
    expect(t!.problemsSorted).toBeUndefined();
  });
});

describe("Measured priors (plan 1b)", () => {
  it("a generated secret or register step starts from the range our runs measured, and says so", () => {
    const t = toTimeline(sample("github"))!;
    const all = steps(t);
    const withPrior = all.filter((s) => s.time.basis.startsWith("Estimate from our measured runs"));
    expect(withPrior.length).toBeGreaterThan(0);
    for (const s of withPrior) {
      expect(s.time.basis).toMatch(/GitHub|Google|Notion|Shopify/);
      expect(s.time.activeMin[1]).toBeLessThanOrEqual(6);
    }
  });

  it("the page writes the code: a done-for-you step before the first connection, when there is OAuth to write", () => {
    const g = sample("github");
    const plain = toTimeline(g)!;
    expect(steps(plain).some((s) => s.id === "get-code")).toBe(false); // no compose oauth, no code step
  });
});

describe("Recorded runs through today's converter", () => {
  const recorded = (slug: string) => {
    const r = JSON.parse(readFileSync(`tests/fixtures/runs/${slug}.json`, "utf8"));
    const text = (r.calls.compose.final.content as { type: string; text?: string }[]).find(
      (b) => b.type === "text",
    )!.text!;
    return { g: Guide.parse(r.guide), c: ComposeOutputRecorded.parse(JSON.parse(text)) as ComposeOutput };
  };

  it("github: the code step is done for you, sits just before the first connection, and carries the code", () => {
    const { g, c } = recorded("github");
    const all = steps(toTimeline(g, c)!);
    const i = all.findIndex((s) => s.id === "get-code");
    expect(i).toBeGreaterThan(-1);
    expect(all[i]).toMatchObject({ owner: "done-for-you", artifacts: ["code"] });
    expect(all[i].time.activeMin).toEqual([5, 10]);
    expect(all.filter((s) => s.artifacts.includes("code"))).toHaveLength(1);
  });
});

describe("done for you, as in the tested guides", () => {
  it("picking scopes is done on the page when it offers scope options; adding them in a console is not", () => {
    const g = sample("gmail");
    const pick = steps(toTimeline(g)!).find((x) => x.title === "Choose Gmail scopes")!;
    expect(pick.owner).toBe("done-for-you");
    expect(pick.time.activeMin).toEqual([1, 2]);
    const add = structuredClone(g);
    add.sections.steps.find((x) => x.id === "s-choose-scopes")!.title = "Add the Gmail scopes in the console";
    expect(steps(toTimeline(add)!).find((x) => x.title.startsWith("Add the Gmail scopes"))!.owner).toBe("you-only");
  });
});

describe("owners a draft can't override", () => {
  it("an agent never signs in or approves consent: such a step is yours; picking scopes is the page's", () => {
    const g = sample("gmail");
    const t = structuredClone(g);
    const test = t.sections.steps.find((x) => x.id === "s-test-own")!;
    test.owner = "agent";
    const pick = t.sections.steps.find((x) => x.id === "s-choose-scopes")!;
    pick.owner = "agent";
    const out = steps(toTimeline(t)!);
    expect(out.find((x) => x.title === test.title)!.owner).toBe("you-only");
    expect(out.find((x) => x.title === pick.title)!.owner).toBe("done-for-you");
    // Console form work stays with the agent.
    expect(out.find((x) => x.title === "Create an OAuth client ID")!.owner).toBe("your-agent");
  });
});

describe("stored guides get today's owner rules when read", () => {
  it("a timeline saved with the agent signing in, and the agent picking scopes, reads with both fixed", async () => {
    const { timelineOf } = await import("@/lib/guides");
    const g = sample("gmail");
    const t = toTimeline(g)!;
    const all = steps(t);
    const test = all.find((x) => x.title === "Test with your own account as a test user")!;
    const pick = all.find((x) => x.title === "Choose Gmail scopes")!;
    // As an older run stored it.
    test.owner = "your-agent";
    test.agentTask = "Test it.";
    pick.owner = "your-agent";
    pick.agentTask = "Pick them.";
    const read = steps(timelineOf({ ...g, timeline: t } as typeof g)!);
    expect(read.find((x) => x.id === test.id)).toMatchObject({ owner: "you-only" });
    expect(read.find((x) => x.id === test.id)!.agentTask).toBeUndefined();
    expect(read.find((x) => x.id === pick.id)).toMatchObject({ owner: "done-for-you", time: { activeMin: [1, 2] } });
  });
});

describe("copying the client ID and secret", () => {
  const withClaim = (text: string) => {
    const g = sample("github");
    const st = g.sections.steps.find((x) => x.title === "Register a new OAuth app")!;
    st.claims = [...st.claims, { ...st.claims[0], id: "c-copy", text }];
    // No step that already copies credentials.
    g.sections.steps = g.sections.steps.filter((x) => !/secret|client id|credential/i.test(x.title));
    return steps(toTimeline(g)!);
  };
  it("is added after the step that creates the app when a claim says where the credentials appear", () => {
    const all = withClaim("The client ID appears on the app page; click Generate a new client secret.");
    const i = all.findIndex((x) => x.id === "copy-credentials");
    expect(i).toBeGreaterThan(0);
    expect(all[i - 1].title).toBe("Register a new OAuth app");
    expect(all[i]).toMatchObject({ owner: "you-only", title: "Copy the client ID and secret" });
    expect(all[i].claims.map((c) => c.id)).toContain("c-copy");
  });
  it("never rests on a claim that only names them, or on production keys", () => {
    const cites = (all: ReturnType<typeof withClaim>) =>
      all.find((x) => x.id === "copy-credentials")?.claims.map((c) => c.id) ?? [];
    expect(cites(withClaim("Apps are free to register; you get a client ID."))).not.toContain("c-copy");
    expect(cites(withClaim("Production client ID and secret appear after approval."))).not.toContain("c-copy");
  });
});

describe("console forms are your agent's (read-time rule)", () => {
  const withStep = (title: string, actions: string[] = []) => {
    const t = toTimeline(sample("github"))!;
    const st = t.phases.flatMap((p) => p.steps)[0];
    Object.assign(st, { title, owner: "you-only", actions: actions.map((a) => ({ do: a })) });
    delete (st as { agentTask?: string }).agentTask;
    return ownerRules(t).phases.flatMap((p) => p.steps)[0];
  };
  it("moves creating the app or adding a redirect URL to your agent, with a task that stops at terms", () => {
    for (const title of ["Create the app in the Developer Console", "Add the redirect URL in OAuth settings"]) {
      const st = withStep(title);
      expect(st.owner, title).toBe("your-agent");
      expect(st.agentTask).toContain(STOP);
      expect(st.ownerWhy).toMatch(/browser agent/);
    }
  });
  it("leaves accounts, money, profiles, store registrations, secrets and submissions with you", () => {
    for (const title of [
      "Create the developer account and fund API credits",
      "Create a Marketplace profile to publish a listing",
      "Register for the Shopify App Store",
      "Create the app and copy the client secret",
      "Fill in the listing form and submit it for review",
    ])
      expect(withStep(title).owner, title).toBe("you-only");
    // Actions don't block it: the agent's task stops before terms, installing and consent.
    const st = withStep("Create the Slack app in App Management", ["Or use the CLI to create and install an app."]);
    expect(st.owner).toBe("your-agent");
    expect(st.agentTask).toContain(STOP);
  });
  it("never changes a tested guide", () => {
    const t = toTimeline(sample("github"))!;
    const tested = { ...t, testedHandsOn: true } as typeof t;
    tested.phases[0].steps[0] = { ...tested.phases[0].steps[0], title: "Create the app", owner: "you-only" };
    expect(ownerRules(tested).phases[0].steps[0].owner).toBe("you-only");
  });
});

describe("adding the redirect URL", () => {
  const variant = (createText: string, otherText: string) => {
    const g = sample("github");
    g.sections.steps = g.sections.steps.filter((x) => !/redirect|callback/i.test(x.title));
    const create = g.sections.steps.find((x) => x.title === "Register a new OAuth app")!;
    create.claims = [{ ...create.claims[0], id: "c-create", text: createText }];
    const other = g.sections.steps.find((x) => /device flow/i.test(x.title))!;
    other.claims = [...other.claims, { ...other.claims[0], id: "c-redir", text: otherText }];
    return steps(toTimeline(g)!);
  };
  it("is a step of its own, your agent's, when a source says where the setting is", () => {
    const all = variant(
      "Click New OAuth App and enter a name.",
      "Add redirect URLs under OAuth settings, in the Redirect URLs field.",
    );
    const r = all.find((x) => x.id === "add-redirect");
    expect(r).toMatchObject({ owner: "your-agent", title: "Add your redirect URL in the console" });
    expect(r!.claims.map((c) => c.id)).toEqual(["c-redir"]);
  });
  it("is part of creating the app when the create form takes it", () => {
    const all = variant(
      "Enter a name and the callback URL, then click Register.",
      "Add redirect URLs under OAuth settings.",
    );
    expect(all.some((x) => x.id === "add-redirect")).toBe(false);
  });
});

describe("the run view's cards show the finished guide's owner", () => {
  it("agrees with the converter on every step of the GitHub sample", () => {
    const g = sample("github");
    const t = toTimeline(g)!;
    const BACK = { "your-agent": "agent", "you-only": "developer", "done-for-you": "page" } as Record<string, string>;
    for (const v1 of g.sections.steps) {
      const s = steps(t).find((x) => x.id === v1.id);
      if (s && BACK[s.owner]) expect(draftOwner(v1.title, v1.owner), v1.title).toBe(BACK[s.owner]);
    }
    expect(draftOwner("Register a new OAuth app", "developer")).toBe("agent");
  });
});
