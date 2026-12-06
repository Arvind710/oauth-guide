import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { V1_SLUG, withV1Fixture } from "../fixtures/samples-only";

vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  hasAnthropic: () => true,
}));
// The pipeline never runs here: generate_guide must only start it and return the run URL.
const started: string[] = [];
vi.mock("@/lib/agent/run", () => ({
  startRun: async ({ runId }: { runId: string }) => {
    started.push(runId);
    return { done: new Promise<void>(() => undefined) }; // still running: its lock stays held
  },
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => undefined,
  after: (p: Promise<unknown>) => void p,
}));

const route = await import("@/app/api/mcp/route");
const { loadGuide } = await import("@/lib/guides");

/** The official MCP client, talking to the route handler in-process (no network). */
async function connect(ip: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), {
    fetch: (input, init) => {
      const req = new Request(input, init);
      req.headers.set("x-forwarded-for", ip);
      const fn = req.method === "GET" ? route.GET : req.method === "DELETE" ? route.DELETE : route.POST;
      return fn(req);
    },
  });
  await client.connect(transport);
  return client;
}

const textOf = (r: unknown) => ((r as { content: { text: string }[] }).content[0]?.text ?? "") as string;

withV1Fixture();

describe("/api/mcp (A30)", () => {
  let client: Client;
  beforeAll(async () => {
    client = await connect("203.0.113.7");
  });
  afterAll(async () => {
    await client.close();
  });

  it("lists the five tools, reads marked read-only", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "find_error",
      "generate_guide",
      "get_guide",
      "get_setup_tasks",
      "list_guides",
    ]);
    expect(tools.find((t) => t.name === "get_guide")?.annotations?.readOnlyHint).toBe(true);
  });

  it("list_guides includes the library guides with Markdown URLs", async () => {
    const guides = JSON.parse(textOf(await client.callTool({ name: "list_guides", arguments: {} }))) as {
      slug: string;
      pattern: string;
      markdown: string;
    }[];
    const github = guides.find((g) => g.slug === "github");
    expect(github?.pattern).toMatch(/^P[1-6]$/);
    expect(github?.markdown).toMatch(/\/guides\/github\.md$/);
  });

  it("get_guide returns a generated guide as a timeline, and a version in the earlier format with evidence tags (AC)", async () => {
    const md = textOf(await client.callTool({ name: "get_guide", arguments: { slug: V1_SLUG } }));
    expect(md).toMatch(/^# Let your users connect/m);
    const json = JSON.parse(
      textOf(await client.callTool({ name: "get_guide", arguments: { slug: V1_SLUG, format: "json" } })),
    );
    expect(json.format).toBe("timeline");
    const v1 = await loadGuide(V1_SLUG);
    const old = textOf(
      await client.callTool({ name: "get_guide", arguments: { slug: V1_SLUG, version: v1!.guide.version } }),
    );
    expect(old).toMatch(/\[(T|S|R)\]/);
    const missing = await client.callTool({ name: "get_guide", arguments: { slug: "no-such-app" } });
    expect(missing.isError).toBe(true);
  });

  it('get_guide("gmail") returns the timeline guide', async () => {
    const md = textOf(await client.callTool({ name: "get_guide", arguments: { slug: "gmail" } }));
    expect(md).toMatch(/^# Let your users connect their Gmail to your app/);
    expect(md).toContain("/guides/gmail");
  });

  it('find_error("AADSTS16000") finds the Outlook blocker (AC)', async () => {
    const hits = JSON.parse(
      textOf(await client.callTool({ name: "find_error", arguments: { text: "AADSTS16000" } })),
    ) as {
      product: string;
      url: string;
    }[];
    expect(hits[0]?.product).toMatch(/Outlook/);
    expect(hits[0]?.url).toMatch(/^http.+\/guides\/outlook\/v\/[0-9A-Z]{26}#claim-/);
  });

  it("generate_guide returns a run URL and counts against the generation limit (AC)", async () => {
    const c = await connect("198.51.100.9");
    const first = JSON.parse(textOf(await c.callTool({ name: "generate_guide", arguments: { app: "Example One" } })));
    expect(first.url).toMatch(/\/runs\/[0-9A-Z]{26}$/);
    expect(started).toContain(first.runId);

    // The same request while it runs attaches to it without using the limit.
    const again = JSON.parse(textOf(await c.callTool({ name: "generate_guide", arguments: { app: "Example One" } })));
    expect(again.runId).toBe(first.runId);

    // Distinct apps use the hourly limit (5 by default): 1 used above, 4 more allowed, then refused.
    for (let i = 0; i < 4; i++) {
      const r = await c.callTool({ name: "generate_guide", arguments: { app: `Example ${i + 2}` } });
      expect(r.isError).toBeFalsy();
    }
    const refused = await c.callTool({ name: "generate_guide", arguments: { app: "Example Six" } });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toMatch(/hourly limit/);
    await c.close();
  });
});
