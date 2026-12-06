import { describe, expect, it } from "vitest";
import {
  checkProbeUrl,
  getFollowing,
  isBlockedAddress,
  mcpHosts,
  ProbeBlockedError,
  runProbes,
  safeLookup,
  type ProbeResponse,
} from "@/lib/agent/probes";

describe("SSRF filter", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "not-an-ip",
  ])("blocks %s", (a) => expect(isBlockedAddress(a)).toBe(true));
  it.each(["140.82.112.3", "142.250.72.14", "2606:4700::6810:84e5"])("allows public %s", (a) =>
    expect(isBlockedAddress(a)).toBe(false),
  );

  it.each([
    "http://example.com/",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://localhost/x",
    "https://metadata.internal/",
    "https://user:pw@example.com/",
    "https://example.com:8443/",
  ])("rejects %s before any request", (u) => expect(() => checkProbeUrl(u)).toThrow(ProbeBlockedError));

  it("rejects a hostname that resolves to loopback (checked at connect time)", async () => {
    const err = await new Promise<Error | null>((resolve) => safeLookup("localhost", {}, (e) => resolve(e)));
    expect(err).toBeInstanceOf(ProbeBlockedError);
  });

  it("re-checks redirect targets and refuses a redirect to a private host", async () => {
    const get = async (url: string): Promise<ProbeResponse> =>
      url.startsWith("https://provider.example")
        ? { url, status: 302, location: "https://169.254.169.254/latest/meta-data", body: "" }
        : { url, status: 200, body: "secret" };
    await expect(getFollowing("https://provider.example/authorize", get)).rejects.toThrow(ProbeBlockedError);
  });

  it("stops after three redirects", async () => {
    let n = 0;
    const get = async (url: string): Promise<ProbeResponse> => ({
      url,
      status: 302,
      location: `https://p.example/${++n}`,
      body: "",
    });
    await expect(getFollowing("https://p.example/0", get)).rejects.toThrow(/redirects/);
  });
});

describe("runProbes", () => {
  it("reads discovery, then probes the authorize endpoint with a dummy client", async () => {
    const seen: string[] = [];
    const get = async (url: string): Promise<ProbeResponse> => {
      seen.push(url);
      if (url.endsWith("/.well-known/openid-configuration"))
        return {
          url,
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            authorization_endpoint: "https://auth.example.com/authorize",
            code_challenge_methods_supported: ["S256"],
          }),
        };
      if (url.startsWith("https://auth.example.com/authorize"))
        return {
          url,
          status: 400,
          contentType: "text/html",
          body: "<h1>Error: invalid_client</h1> The OAuth client was not found.",
        };
      return { url, status: 404, body: "" };
    };
    const records = await runProbes({ hosts: ["auth.example.com"] }, { get });
    expect(records[0]).toMatchObject({ status: 200, conclusive: true });
    expect(records[0].summary).toContain("PKCE methods: S256");
    const authorize = records.at(-1)!;
    expect(authorize.url).toContain("client_id=oauth-guide-probe");
    expect(authorize).toMatchObject({ status: 400, conclusive: true });
    expect(authorize.excerpt).toContain("invalid_client");
  });

  it("records a failed probe as inconclusive, never as a fact", async () => {
    const get = async (): Promise<ProbeResponse> => {
      throw new Error("timeout");
    };
    const records = await runProbes({ hosts: ["x.example"] }, { get });
    expect(records.every((r) => !r.conclusive && r.status === "error")).toBe(true);
  });

  const json = (url: string, body: unknown): ProbeResponse => ({
    url,
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

  it("reads the provider's MCP server and notes self-registration (A40)", async () => {
    const get = async (url: string): Promise<ProbeResponse> => {
      if (url === "https://mcp.example.com/.well-known/oauth-protected-resource/mcp")
        return json(url, {
          resource: "https://mcp.example.com/mcp",
          authorization_servers: ["https://mcp.example.com"],
        });
      if (url === "https://mcp.example.com/.well-known/oauth-authorization-server")
        return json(url, {
          issuer: "https://mcp.example.com",
          authorization_endpoint: "https://mcp.example.com/authorize",
          token_endpoint: "https://mcp.example.com/token",
          registration_endpoint: "https://mcp.example.com/register",
          code_challenge_methods_supported: ["S256"],
          scopes_supported: ["read", "write"],
        });
      return { url, status: 404, body: "" };
    };
    const records = await runProbes({ hosts: ["developers.example.com"] }, { get });
    const mcp = records.find((r) => r.kind === "mcp")!;
    expect(mcp).toMatchObject({
      conclusive: true,
      url: "https://mcp.example.com/.well-known/oauth-authorization-server",
    });
    expect(mcp.mcp).toEqual({
      server: "https://mcp.example.com/mcp",
      registrationEndpoint: "https://mcp.example.com/register",
      pkce: ["S256"],
      scopes: ["read", "write"],
    });
    expect(mcp.excerpt).toContain("registration_endpoint");
    expect(mcp.summary).toContain("register itself");
  });

  it("says when an MCP server has no self-registration, and ignores hosts that aren't OAuth servers", async () => {
    const get = async (url: string): Promise<ProbeResponse> => {
      if (url === "https://mcp.example.com/.well-known/oauth-authorization-server")
        return json(url, {
          authorization_endpoint: "https://mcp.example.com/authorize",
          token_endpoint: "https://mcp.example.com/token",
        });
      if (url.startsWith("https://mcp.other.org/")) return json(url, { hello: "world" });
      return { url, status: 404, body: "" };
    };
    const records = await runProbes({ hosts: ["api.other.org", "example.com"] }, { get });
    const mcp = records.filter((r) => r.kind === "mcp");
    expect(mcp).toHaveLength(1);
    expect(mcp[0].mcp).toMatchObject({ server: "https://mcp.example.com", registrationEndpoint: null });
    expect(mcp[0].summary).toContain("needs a registered OAuth app");
  });

  it("guesses MCP hosts from registrable domains", () => {
    expect(mcpHosts(["developers.notion.com", "api.notion.com", "linear.app", "x.co.uk"])).toEqual([
      "mcp.notion.com",
      "mcp.linear.app",
    ]);
    expect(mcpHosts(["shop.example.co.uk", "10.0.0.1"])).toEqual(["mcp.example.co.uk"]);
  });
});
