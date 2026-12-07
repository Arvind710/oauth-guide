import { lookup as dnsLookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { gunzipSync } from "node:zlib";

/**
 * P2b credential-free probes (A21) and the SSRF-safe fetcher they use
 * (architecture §12). Probes read public OAuth metadata and the provider's
 * own error for a dummy client. They never sign in, register or submit.
 */
export const PROBE_USER_AGENT = "oauth-guide-probe/1.0 (+https://oauth-guide-hub.vercel.app)";
export const PROBE_CLIENT_ID = "oauth-guide-probe";
export const PROBE_REDIRECT = "https://oauth-guide-hub.vercel.app/probe-callback";
const TIMEOUT_MS = 5_000;
const MAX_BYTES = 256 * 1024;
const MAX_REDIRECTS = 3;

// Separate lists: Node matches IPv4 addresses against IPv4-mapped IPv6 subnets.
const blocked4 = new BlockList();
const blocked6 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked4.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked6.addSubnet(net, prefix, "ipv6");

/** True when an address is private, loopback, link-local, reserved or mapped. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return true;
  if (family === 6) {
    if (/^(0*:)*:?ffff:/i.test(address) || /^::ffff/i.test(address)) return true; // IPv4-mapped: refuse
    return blocked6.check(address, "ipv6");
  }
  return blocked4.check(address, "ipv4");
}

export class ProbeBlockedError extends Error {}

/** URL-level checks before any DNS: HTTPS only, no credentials, no IP literals to private ranges. */
export function checkProbeUrl(raw: string): URL {
  const u = new URL(raw);
  if (u.protocol !== "https:") throw new ProbeBlockedError(`Only HTTPS is probed (${u.protocol}).`);
  if (u.username || u.password) throw new ProbeBlockedError("URLs with credentials are not probed.");
  if (u.port && u.port !== "443") throw new ProbeBlockedError("Only port 443 is probed.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isBlockedAddress(host)) throw new ProbeBlockedError(`Address ${host} is not public.`);
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local"))
    throw new ProbeBlockedError(`Host ${host} is not public.`);
  return u;
}

/**
 * DNS lookup that rejects any non-public answer. Used as the socket's lookup,
 * so the checked address is the one connected to (no DNS-rebinding gap).
 */
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses as unknown as { address: string; family: number }[];
    const bad = list.find((a) => isBlockedAddress(a.address));
    if (bad || list.length === 0)
      return callback(new ProbeBlockedError(`${hostname} resolves to a non-public address.`), "", 0);
    if ((options as { all?: boolean }).all)
      return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

export interface ProbeResponse {
  url: string;
  status: number;
  location?: string;
  contentType?: string;
  body: string;
}

export type ProbeFetch = (url: string) => Promise<ProbeResponse>;

/** One GET with the SSRF guards; redirects are returned, not followed. */
export const safeGet: ProbeFetch = (raw) =>
  new Promise((resolve, reject) => {
    const u = checkProbeUrl(raw);
    const req = request(
      u,
      {
        method: "GET",
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: { "user-agent": PROBE_USER_AGENT, accept: "application/json, text/html;q=0.8" },
      },
      (res) => {
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            res.destroy();
            return;
          }
          chunks.push(c);
        });
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          // Some APIs (Stack Exchange) always compress; the output is capped like the input.
          let raw = Buffer.concat(chunks);
          if (res.headers["content-encoding"] === "gzip")
            try {
              raw = gunzipSync(raw, { maxOutputLength: MAX_BYTES * 4 });
            } catch {
              raw = Buffer.alloc(0);
            }
          resolve({
            url: u.toString(),
            status: res.statusCode ?? 0,
            location: res.headers.location,
            contentType: res.headers["content-type"],
            body: raw.toString("utf8"),
          });
        };
        res.on("end", done);
        res.on("close", done);
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });

/** Follow up to three redirects, re-checking every hop. */
export async function getFollowing(
  url: string,
  get: ProbeFetch = safeGet,
): Promise<ProbeResponse & { hops: string[] }> {
  const hops: string[] = [];
  let current = url;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    checkProbeUrl(current); // every hop, including redirect targets
    const res = await get(current);
    if (res.status >= 300 && res.status < 400 && res.location) {
      hops.push(current);
      current = new URL(res.location, current).toString();
      continue;
    }
    return { ...res, hops };
  }
  throw new ProbeBlockedError(`More than ${MAX_REDIRECTS} redirects.`);
}

/**
 * Candidate MCP hosts: mcp.{registrable domain} of each probed host, at most
 * two. The registrable domain is the last two labels, or three for
 * two-letter second-level suffixes such as co.uk.
 */
export function mcpHosts(hosts: string[]): string[] {
  const roots = hosts
    .map((h) => h.toLowerCase().replace(/\.$/, ""))
    .filter((h) => h.includes(".") && !isIP(h))
    .map((h) => {
      const parts = h.split(".");
      const n = parts.length >= 3 && /^(co|com|org|net|ac|gov)$/.test(parts.at(-2)!) ? 3 : 2;
      return parts.slice(-n).join(".");
    });
  return [...new Set(roots)].slice(0, 2).map((r) => `mcp.${r}`);
}

export interface ProbeRecord {
  url: string;
  at: string;
  status: number | "error";
  summary: string;
  /** Short excerpt of the response used as the quote of a T-probe note. */
  excerpt: string;
  conclusive: boolean;
  kind?: "discovery" | "authorize" | "mcp";
  /** Set by the MCP probe: what the provider's MCP server says about OAuth. */
  mcp?: McpFinding;
}

/** What a provider's MCP server publishes about OAuth, read without signing in. */
export interface McpFinding {
  /** The MCP endpoint (from protected-resource metadata) or the MCP host's origin. */
  server: string;
  /** Dynamic client registration endpoint, when the authorization server lists one. */
  registrationEndpoint: string | null;
  pkce: string[];
  scopes: string[];
}

const excerptOf = (body: string) => body.replace(/\s+/g, " ").trim().slice(0, 280);

function discoverySummary(json: Record<string, unknown>): string {
  const parts = [`authorization endpoint ${json.authorization_endpoint ?? "not listed"}`];
  if (typeof json.token_endpoint === "string") parts.push(`token endpoint ${json.token_endpoint}`);
  if (Array.isArray(json.scopes_supported)) parts.push(`${json.scopes_supported.length} scopes listed`);
  if (Array.isArray(json.code_challenge_methods_supported))
    parts.push(`PKCE methods: ${json.code_challenge_methods_supported.join(", ")}`);
  if (Array.isArray(json.grant_types_supported)) parts.push(`grant types: ${json.grant_types_supported.join(", ")}`);
  return `Discovery document found: ${parts.join("; ")}.`;
}

/**
 * Run the probes for a provider: discovery documents on the candidate hosts,
 * then the authorize endpoint with a dummy client. Bounded by `budgetMs`.
 */
export async function runProbes(
  input: { hosts: string[]; authorizeUrl?: string },
  options: { get?: ProbeFetch; budgetMs?: number; now?: () => Date } = {},
): Promise<ProbeRecord[]> {
  const get = options.get ?? safeGet;
  const now = options.now ?? (() => new Date());
  const records: ProbeRecord[] = [];
  const deadline = Date.now() + (options.budgetMs ?? 10_000);
  let authorizeUrl = input.authorizeUrl;

  const attempt = async (url: string, interpret: (r: ProbeResponse) => Omit<ProbeRecord, "url" | "at">) => {
    if (Date.now() > deadline) return;
    const at = now().toISOString();
    try {
      const res = await getFollowing(url, get);
      records.push({ url, at, ...interpret(res) });
    } catch (e) {
      const blockedProbe = e instanceof ProbeBlockedError;
      records.push({
        url,
        at,
        status: "error",
        summary: blockedProbe ? `Probe not run: ${e.message}` : "Probe inconclusive: no response.",
        excerpt: "",
        conclusive: false,
      });
    }
  };

  /** One GET for a JSON document; records nothing, returns null on any failure. */
  const attemptJson = async (url: string): Promise<Record<string, unknown> | null> => {
    if (Date.now() > deadline) return null;
    try {
      const res = await getFollowing(url, get);
      if (res.status !== 200 || !(res.contentType ?? "").includes("json")) return null;
      const json: unknown = JSON.parse(res.body);
      return json && typeof json === "object" && !Array.isArray(json) ? (json as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  /**
   * The provider's MCP server, when it runs one at mcp.{domain}: its
   * protected-resource metadata names the authorization server, whose metadata
   * says whether clients can register themselves (RFC 7591). GETs only.
   */
  const probeMcp = async (candidates: string[], getJson: typeof attemptJson) => {
    for (const host of mcpHosts(candidates)) {
      const at = now().toISOString();
      let server = `https://${host}`;
      let asBase = server;
      for (const path of ["/.well-known/oauth-protected-resource/mcp", "/.well-known/oauth-protected-resource"]) {
        const pr = await getJson(`https://${host}${path}`);
        const servers = pr?.authorization_servers;
        if (pr && Array.isArray(servers) && typeof servers[0] === "string") {
          if (typeof pr.resource === "string" && pr.resource.startsWith("https://")) server = pr.resource;
          asBase = servers[0].replace(/\/$/, "");
          break;
        }
      }
      const metaUrl = `${asBase}/.well-known/oauth-authorization-server`;
      const meta = await getJson(metaUrl);
      if (!meta || typeof meta.authorization_endpoint !== "string" || typeof meta.token_endpoint !== "string") continue;
      const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
      const registration =
        typeof meta.registration_endpoint === "string" && meta.registration_endpoint.startsWith("https://")
          ? meta.registration_endpoint
          : null;
      const finding: McpFinding = {
        server,
        registrationEndpoint: registration,
        pkce: strings(meta.code_challenge_methods_supported),
        scopes: strings(meta.scopes_supported).slice(0, 12),
      };
      const shown = {
        issuer: meta.issuer,
        authorization_endpoint: meta.authorization_endpoint,
        token_endpoint: meta.token_endpoint,
        registration_endpoint: meta.registration_endpoint ?? null,
        code_challenge_methods_supported: meta.code_challenge_methods_supported ?? null,
      };
      records.push({
        url: metaUrl,
        at,
        status: 200,
        kind: "mcp",
        summary: registration
          ? `MCP server ${server} uses OAuth; its authorization server lists a client registration endpoint (${registration}), so an MCP client can register itself without a pre-created OAuth app.`
          : `MCP server ${server} uses OAuth; its authorization server lists no client registration endpoint, so connecting through it needs a registered OAuth app.`,
        excerpt: JSON.stringify(shown).slice(0, 600),
        conclusive: true,
        mcp: finding,
      });
      return;
    }
  };

  const hosts = [...new Set(input.hosts.filter(Boolean))].slice(0, 3);
  for (const host of hosts)
    for (const path of ["/.well-known/openid-configuration", "/.well-known/oauth-authorization-server"]) {
      await attempt(`https://${host}${path}`, (res) => {
        if (res.status === 200 && (res.contentType ?? "").includes("json")) {
          try {
            const json = JSON.parse(res.body) as Record<string, unknown>;
            if (!authorizeUrl && typeof json.authorization_endpoint === "string")
              authorizeUrl = json.authorization_endpoint;
            return {
              status: res.status,
              summary: discoverySummary(json),
              excerpt: excerptOf(res.body),
              conclusive: true,
            };
          } catch {
            /* fall through */
          }
        }
        return {
          status: res.status,
          summary: `No discovery document (HTTP ${res.status}).`,
          excerpt: "",
          conclusive: false,
        };
      });
      if (records.at(-1)?.conclusive) break;
    }

  await probeMcp(hosts, attemptJson);

  if (authorizeUrl) {
    try {
      const u = new URL(authorizeUrl);
      u.searchParams.set("client_id", PROBE_CLIENT_ID);
      u.searchParams.set("response_type", "code");
      u.searchParams.set("redirect_uri", PROBE_REDIRECT);
      await attempt(u.toString(), (res) => {
        const text = excerptOf(res.body.replace(/<[^>]+>/g, " "));
        const conclusive = res.status >= 400 && res.status < 500 && text.length > 0;
        return {
          status: res.status,
          summary: conclusive
            ? `The authorize endpoint rejects an unregistered client with HTTP ${res.status}.`
            : `Probe inconclusive: authorize endpoint returned HTTP ${res.status}.`,
          excerpt: text,
          conclusive,
        };
      });
    } catch {
      /* invalid URL: no probe */
    }
  }
  return records;
}
