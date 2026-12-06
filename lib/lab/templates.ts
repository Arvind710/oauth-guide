import type { ArtifactKey, LabGuide } from "@/lib/schema/guide-v2";

/**
 * Everything the guide writes for the developer, filled from their inputs.
 * Pure functions, run in the browser: no model call, no network. The code
 * templates use only each language's standard library so they run with no
 * install; the TypeScript one was run end to end in the hands-on session.
 */
export interface LabInputs {
  appName: string;
  domain: string;
  supportEmail: string;
  redirectUri: string;
  scopes: string[];
  /** What the agent does with the data, one sentence ("triages my inbox and drafts replies"). */
  purpose: string;
}

export const DEFAULT_INPUTS: LabInputs = {
  appName: "Acme Agent",
  domain: "acme-agent.example",
  supportEmail: "support@acme-agent.example",
  redirectUri: "http://localhost:8787/oauth/callback",
  scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
  purpose: "reads the user's recent email to summarise it and suggest replies",
};

/** Fill {{placeholders}} in step text and agent tasks. */
export function fill(text: string, i: LabInputs): string {
  const values: Record<string, string> = {
    appName: i.appName,
    domain: i.domain,
    supportEmail: i.supportEmail,
    redirectUri: i.redirectUri,
    origin: originOf(i.redirectUri),
    scopes: i.scopes.join(" "),
    scopeList: i.scopes.map(short).join(", "),
    homepage: `https://${i.domain}`,
    privacyUrl: `https://${i.domain}/privacy`,
    purpose: i.purpose,
  };
  return text.replace(/\{\{(\w+)\}\}/g, (m, k: string) => values[k] ?? m);
}

export const short = (scope: string) => scope.replace("https://www.googleapis.com/auth/", "");

function originOf(uri: string): string {
  try {
    return new URL(uri).origin;
  } catch {
    return uri;
  }
}

function listenPort(uri: string): { port: number; path: string; local: boolean } {
  try {
    const u = new URL(uri);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    return { port: Number(u.port || (u.protocol === "https:" ? 443 : 80)), path: u.pathname, local };
  } catch {
    return { port: 8787, path: "/oauth/callback", local: true };
  }
}

export interface Artifact {
  key: ArtifactKey | `code-${string}`;
  title: string;
  /** Who it's for and what to do with it. */
  use: string;
  lang: "text" | "markdown" | "ts" | "python" | "bash" | "json";
  body: string;
  filename?: string;
}

export function codeArtifacts(g: LabGuide, i: LabInputs): Artifact[] {
  return [
    {
      key: "code-ts",
      title: "TypeScript (Node 22.18+)",
      lang: "ts",
      filename: "gmail-oauth.ts",
      body: tsCode(g, i),
      use: "Run with `node gmail-oauth.ts`. Node runs TypeScript directly; no packages to install.",
    },
    {
      key: "code-python",
      title: "Python 3",
      lang: "python",
      filename: "gmail_oauth.py",
      body: pyCode(g, i),
      use: "Run with `python3 gmail_oauth.py`. Standard library only.",
    },
    {
      key: "code-curl",
      title: "curl",
      lang: "bash",
      filename: "gmail-oauth.sh",
      body: curlCode(g, i),
      use: "Each request by hand, to see exactly what goes over the wire.",
    },
  ];
}

function tsCode(g: LabGuide, i: LabInputs): string {
  const { port, path, local } = listenPort(i.redirectUri);
  const extra = Object.entries(g.endpoints.extraAuthParams)
    .map(([k, v]) => `\n  ${k}: ${JSON.stringify(v)},`)
    .join("");
  return `// ${i.appName}: ${g.product} OAuth, end to end: consent → tokens → refresh → first API call.
// Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your shell first (never commit the secret), then:
//   node gmail-oauth.ts
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";
if (!CLIENT_ID || !CLIENT_SECRET) throw new Error("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET");

const REDIRECT_URI = ${JSON.stringify(i.redirectUri)}; // must match the client's Authorized redirect URI exactly
const SCOPES = ${JSON.stringify(i.scopes.join(" "))};

// state protects against forged callbacks; PKCE (verifier/challenge) protects the code in transit.
const state = randomBytes(16).toString("hex");
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");

const auth = new URL(${JSON.stringify(g.endpoints.authorize)});
auth.search = new URLSearchParams({
  client_id: CLIENT_ID,
  redirect_uri: REDIRECT_URI,
  response_type: "code",
  scope: SCOPES,
  access_type: "offline", // ask for a refresh token
  prompt: "consent", // a refresh token comes only with a consent screen
  include_granted_scopes: "true",
  state,
  code_challenge: challenge,
  code_challenge_method: "S256",${extra}
}).toString();

async function token(params: Record<string, string>) {
  const res = await fetch(${JSON.stringify(g.endpoints.token)}, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(\`token endpoint: \${body.error}: \${body.error_description ?? ""}\`);
  return body as { access_token: string; refresh_token?: string; expires_in: number; scope: string };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", REDIRECT_URI);
  if (url.pathname !== ${JSON.stringify(path)}) return void res.writeHead(404).end();
  try {
    if (url.searchParams.get("error")) throw new Error(\`consent: \${url.searchParams.get("error")}\`);
    if (url.searchParams.get("state") !== state) throw new Error("state mismatch: ignore this callback");
    // 1. Exchange the one-time code for tokens.
    const first = await token({ grant_type: "authorization_code", code: url.searchParams.get("code") ?? "", redirect_uri: REDIRECT_URI, code_verifier: verifier });
    console.log("1. Code exchanged. Scopes granted:", first.scope);
    console.log("   Refresh token received:", Boolean(first.refresh_token), "(store it encrypted; it is the long-lived credential)");
    // 2. Refresh, as your agent will whenever the access token (about an hour) expires.
    const refreshed = first.refresh_token ? await token({ grant_type: "refresh_token", refresh_token: first.refresh_token }) : first;
    console.log("2. Refreshed. New access token expires in", refreshed.expires_in, "s");
    // 3. First API call: ${g.endpoints.firstCall.label}.
    const api = await fetch(${JSON.stringify(g.endpoints.firstCall.url)}, { headers: { Authorization: \`Bearer \${refreshed.access_token}\` } });
    const profile = await api.json();
    console.log("3. ${g.endpoints.firstCall.label}:", api.status, api.ok ? { messagesTotal: profile.messagesTotal, threadsTotal: profile.threadsTotal } : profile);
    res.writeHead(200, { "Content-Type": "text/plain" }).end("Connected. You can close this tab; see the terminal.");
  } catch (e) {
    console.error(String(e));
    res.writeHead(400, { "Content-Type": "text/plain" }).end(String(e));
  } finally {
    server.close();
  }
});
${local ? `server.listen(${port}, () => console.log("Open this URL to connect:\\n" + auth.toString()));` : `// Your redirect URI is not on localhost: mount the handler above at ${path} in your web server.\nserver.listen(${port});\nconsole.log("Open this URL to connect:\\n" + auth.toString());`}
`;
}

function pyCode(g: LabGuide, i: LabInputs): string {
  const { port, path } = listenPort(i.redirectUri);
  const extra = Object.entries(g.endpoints.extraAuthParams)
    .map(([k, v]) => `\n    ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
    .join("");
  return `# ${i.appName}: ${g.product} OAuth, end to end: consent -> tokens -> refresh -> first API call.
# Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your shell first (never commit the secret), then:
#   python3 gmail_oauth.py
import base64, hashlib, json, os, secrets, urllib.error, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

CLIENT_ID = os.environ["GOOGLE_CLIENT_ID"]
CLIENT_SECRET = os.environ["GOOGLE_CLIENT_SECRET"]
REDIRECT_URI = ${JSON.stringify(i.redirectUri)}  # must match the client's Authorized redirect URI exactly
SCOPES = ${JSON.stringify(i.scopes.join(" "))}

state = secrets.token_hex(16)
verifier = secrets.token_urlsafe(32)
challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()

auth_url = ${JSON.stringify(g.endpoints.authorize)} + "?" + urllib.parse.urlencode({
    "client_id": CLIENT_ID,
    "redirect_uri": REDIRECT_URI,
    "response_type": "code",
    "scope": SCOPES,
    "access_type": "offline",  # ask for a refresh token
    "prompt": "consent",  # a refresh token comes only with a consent screen
    "include_granted_scopes": "true",
    "state": state,
    "code_challenge": challenge,
    "code_challenge_method": "S256",${extra}
})


def token(params):
    data = urllib.parse.urlencode({"client_id": CLIENT_ID, "client_secret": CLIENT_SECRET, **params}).encode()
    try:
        with urllib.request.urlopen(urllib.request.Request(${JSON.stringify(g.endpoints.token)}, data=data)) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        body = json.load(e)
        raise RuntimeError(f"token endpoint: {body.get('error')}: {body.get('error_description', '')}")


class Callback(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(url.query))
        if url.path != ${JSON.stringify(path)}:
            return self.send_error(404)
        try:
            if "error" in q:
                raise RuntimeError(f"consent: {q['error']}")
            if q.get("state") != state:
                raise RuntimeError("state mismatch: ignore this callback")
            first = token({"grant_type": "authorization_code", "code": q.get("code", ""), "redirect_uri": REDIRECT_URI, "code_verifier": verifier})
            print("1. Code exchanged. Scopes granted:", first["scope"])
            print("   Refresh token received:", "refresh_token" in first, "(store it encrypted)")
            fresh = token({"grant_type": "refresh_token", "refresh_token": first["refresh_token"]}) if "refresh_token" in first else first
            print("2. Refreshed. New access token expires in", fresh["expires_in"], "s")
            req = urllib.request.Request(${JSON.stringify(g.endpoints.firstCall.url)}, headers={"Authorization": f"Bearer {fresh['access_token']}"})
            with urllib.request.urlopen(req) as r:
                p = json.load(r)
            print("3. ${g.endpoints.firstCall.label}:", r.status, {"messagesTotal": p.get("messagesTotal"), "threadsTotal": p.get("threadsTotal")})
            self.send_response(200); self.end_headers(); self.wfile.write(b"Connected. See the terminal.")
        except Exception as e:  # noqa: BLE001
            print(e)
            self.send_response(400); self.end_headers(); self.wfile.write(str(e).encode())


print("Open this URL to connect:\\n" + auth_url)
HTTPServer(("localhost", ${port}), Callback).handle_request()
`;
}

function curlCode(g: LabGuide, i: LabInputs): string {
  return `# ${i.appName}: ${g.product} OAuth by hand. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first.
REDIRECT_URI=${shq(i.redirectUri)}
SCOPES=${shq(i.scopes.join(" "))}

# 1. Open this URL and consent. The browser then shows "This site can't be reached" (nothing listens
#    on the redirect URI): that's expected. Copy the "code" parameter from the address bar.
echo "${g.endpoints.authorize}?client_id=$GOOGLE_CLIENT_ID&redirect_uri=$(printf %s "$REDIRECT_URI" | jq -sRr @uri)&response_type=code&access_type=offline&prompt=consent&scope=$(printf %s "$SCOPES" | jq -sRr @uri)"
read -r -p "Paste the code: " CODE

# 2. Exchange the code for tokens (within a few minutes; codes are one-time).
curl -s ${g.endpoints.token} \\
  --data-urlencode "code=$CODE" \\
  --data-urlencode "client_id=$GOOGLE_CLIENT_ID" \\
  --data-urlencode "client_secret=$GOOGLE_CLIENT_SECRET" \\
  --data-urlencode "redirect_uri=$REDIRECT_URI" \\
  --data-urlencode "grant_type=authorization_code" | tee tokens.json | jq '{scope, expires_in, has_refresh: (.refresh_token != null)}'

# 3. Refresh.
curl -s ${g.endpoints.token} \\
  --data-urlencode "refresh_token=$(jq -r .refresh_token tokens.json)" \\
  --data-urlencode "client_id=$GOOGLE_CLIENT_ID" \\
  --data-urlencode "client_secret=$GOOGLE_CLIENT_SECRET" \\
  --data-urlencode "grant_type=refresh_token" | jq '{expires_in}'

# 4. First API call: ${g.endpoints.firstCall.label}.
curl -s -H "Authorization: Bearer $(jq -r .access_token tokens.json)" ${g.endpoints.firstCall.url} | jq '{messagesTotal, threadsTotal}'
${g.endpoints.revoke ? `\n# Done testing? Revoke the grant (expect HTTP 200), then delete tokens.json.\ncurl -s -o /dev/null -w "revoke: HTTP %{http_code}\\n" --data-urlencode "token=$(jq -r .refresh_token tokens.json)" ${g.endpoints.revoke} && rm tokens.json\n` : ""}`;
}

const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** The non-code artifacts, by key. Text the developer reviews, edits and sends or pastes. */
export function textArtifact(key: Exclude<ArtifactKey, "code">, g: LabGuide, i: LabInputs): Artifact {
  const scopes = g.scopes.filter((s) => i.scopes.includes(s.scope));
  switch (key) {
    case "config":
      return {
        key,
        lang: "text",
        title: "Values to paste into the console",
        use: "Each line is a console field and the exact value to enter.",
        body: [
          "Branding",
          `  App name: ${i.appName}`,
          `  User support email: pick your Google account, or a Google Group you manage (it is a dropdown)`,
          `  App home page: https://${i.domain}`,
          `  App privacy policy link: https://${i.domain}/privacy`,
          `  Authorized domains: ${i.domain}`,
          `  Developer contact email: ${i.supportEmail}   (press Enter to make it a chip)`,
          "Data access (scopes)",
          ...scopes.map((s) => `  ${s.scope}   (${s.tier})`),
          "Clients › Create client",
          "  Application type: Web application",
          `  Name: ${i.appName} web`,
          `  Authorized JavaScript origins: (leave empty for a server-side flow)`,
          `  Authorized redirect URIs: ${i.redirectUri}`,
        ].join("\n"),
      };
    case "limited-use":
      return {
        key,
        lang: "text",
        title: "Limited Use disclosure",
        use: "Put this on your homepage or privacy policy, where users can see it. Google's pages read do not prescribe exact wording; this is the wording developers commonly use.",
        body: `${i.appName}'s use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy (https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.`,
      };
    case "privacy-section":
      return {
        key,
        lang: "markdown",
        title: "Privacy policy section: Google user data",
        use: "Add to the privacy policy hosted on your homepage's domain. Google rejects generic policies that never mention Google user data. Have it reviewed; this is a starting draft, not legal advice.",
        body: `## Google user data

${i.appName} accesses your Gmail data only after you connect your Google account and grant permission.

**What we access.** ${scopes.map((s) => `${s.label} (\`${short(s.scope)}\`)`).join("; ")}.

**How we use it.** ${i.appName} ${i.purpose}. We use Google user data only to provide and improve these user-facing features.

**Storage.** We store OAuth tokens encrypted at rest. We keep message content only as long as needed to provide the feature, and delete it when you disconnect.

**Sharing.** We do not sell Google user data, use it for advertising, or let humans read it, except with your consent, for security purposes, to comply with law, or when aggregated and anonymised for internal operations.

**Your control.** Disconnect at any time in ${i.appName}'s settings or at https://myaccount.google.com/permissions; we then delete your tokens and stored Gmail data.

${i.appName}'s use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.

Contact: ${i.supportEmail}`,
      };
    case "justification":
      return {
        key,
        lang: "text",
        title: "Scope justifications for the verification form",
        use: "One per scope. Google asks why each scope is needed and why a narrower one won't do. Edit the feature names to match your app.",
        body: scopes
          .map((s) => {
            const narrower = g.scopes.filter(
              (o) => o.tier !== "restricted" && o.scope !== s.scope && rank(o.tier) < rank(s.tier),
            );
            return `${short(s.scope)} (${s.tier})
Feature: ${i.appName} ${i.purpose}. This feature ${s.use}.
Why narrower scopes are not enough: ${narrower.length ? narrower.map((n) => `${short(n.scope)} only ${n.use}`).join("; ") : "no narrower Gmail scope provides this access"}, which does not cover this feature.
Where it appears in the demo video: [timestamp]`;
          })
          .join("\n\n"),
      };
    case "video-script":
      return {
        key,
        lang: "markdown",
        title: "Demo video shot list",
        use: "Record in English, show the real app, upload as an unlisted video and paste the link into the form.",
        body: `1. Open https://${i.domain} and show the app name **${i.appName}** and the privacy policy link.
2. Start "Connect Gmail" in the app.
3. Show the browser address bar on Google's consent screen (it carries your client ID), then the full consent screen with the app name and every requested scope.
4. Grant access.
${scopes.map((s, n) => `${5 + n}. Show the feature that uses \`${short(s.scope)}\`: ${s.use}.`).join("\n")}
${5 + scopes.length}. Show where a user disconnects, and say what happens to their data.`,
      };
    case "pilot-brief":
      return {
        key,
        lang: "text",
        title: "Message to pilot users (before they connect)",
        use: "Send to each test user. Without it, many click 'Back to safety' on Google's warning.",
        body: `Hi,

Thanks for trying ${i.appName}. When you click "Connect Gmail", Google will show a screen saying "Google hasn't verified this app" because we're still in testing. That's expected for apps in testing.

To continue: check the app name says ${i.appName}, click "Continue", then review and allow the permissions. ${i.appName} ${i.purpose}.

Access expires after 7 days while we're in testing, so you may be asked to reconnect. You can remove access any time at https://myaccount.google.com/permissions.

Questions: ${i.supportEmail}`,
      };
    case "admin-note":
      return {
        key,
        lang: "text",
        title: "Note to a customer's Google Workspace admin",
        use: "Forward to a customer whose users get admin_policy_enforced or can't connect.",
        body: `Subject: Allow ${i.appName} to access Gmail for your users

Hi,

Some of your users want to connect ${i.appName} to Gmail. Your Google Workspace settings currently block it. To allow it:

1. Admin console › Security › Access and data control › API controls › Manage App Access.
2. Find ${i.appName} by name or by OAuth client ID [paste your client ID].
3. Set access to Trusted (or Limited, if your policy allows unrestricted services only).

What ${i.appName} accesses: ${scopes.map((s) => short(s.scope)).join(", ")}. It ${i.purpose}. Privacy policy: https://${i.domain}/privacy.

Questions: ${i.supportEmail}`,
      };
    case "reviewer-reply":
      return {
        key,
        lang: "text",
        title: "Reply to a Google reviewer",
        use: "Reply on the same email thread. Answer each point they raise, in order; change only what they asked about.",
        body: `Hello,

Thank you for reviewing ${i.appName} (project [project ID]). Point by point:

1. [Their point]: [what you changed, with the exact URL or timestamp]
2. [Their point]: [...]

Scopes requested: ${scopes.map((s) => short(s.scope)).join(", ")}. Each is used as shown in the demo video at [timestamps]; we chose them because ${i.appName} ${i.purpose} and no narrower scope supports this.

Homepage: https://${i.domain} · Privacy policy: https://${i.domain}/privacy

Best regards,
[Name], ${i.appName}`,
      };
    case "dns-record":
      return {
        key,
        lang: "text",
        title: "DNS record for domain verification",
        use: "Search Console gives you the exact token; add it as a TXT record at your DNS provider, then click Verify.",
        body: `Type: TXT
Host / name: @ (the root of ${i.domain})
Value: google-site-verification=<token from Search Console>
TTL: default`,
      };
  }
}

const rank = (t: string) => ["non-sensitive", "sensitive", "restricted"].indexOf(t);
