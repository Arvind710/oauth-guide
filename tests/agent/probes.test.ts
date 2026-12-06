import { describe, expect, it } from "vitest";
import {
  checkProbeUrl,
  getFollowing,
  isBlockedAddress,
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
});
