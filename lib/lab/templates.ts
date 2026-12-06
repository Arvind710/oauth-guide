import type { LabGuide, OAuthSpec } from "@/lib/schema/guide-v2";
import { chosenScopes, scopesOf, type Answers } from "./path";

/**
 * Everything the guide writes for the developer, filled from their inputs.
 * Pure functions, run in the browser: no model call, no network. The code
 * templates use only each language's standard library so they run with no
 * install; the TypeScript one was run end to end in the hands-on session.
 */
/** The reader's details, by field ID (appName, redirectUri and whatever else the guide asks for). */
export type LabInputs = Record<string, string>;

export const defaultInputs = (g: LabGuide): LabInputs => Object.fromEntries(g.fields.map((f) => [f.id, f.default]));

/** Keep only the guide's fields, as strings; fill gaps with the defaults. */
export function cleanInputs(g: LabGuide, raw: unknown): LabInputs {
  const base = defaultInputs(g);
  if (!raw || typeof raw !== "object") return base;
  return Object.fromEntries(
    g.fields.map((f) => {
      const v = (raw as Record<string, unknown>)[f.id];
      return [f.id, typeof v === "string" ? v.slice(0, 500) : base[f.id]];
    }),
  );
}

/**
 * Everything a {{placeholder}} can name: the reader's fields, a few derived
 * values (origin, homepage, privacyUrl when there is a domain), the chosen
 * scopes ({{scopes}}, {{scopeList}}, {{scopeNames}}) and each answer in words
 * ({{answer_<question id>}}). Computed once per render and passed to `fill`.
 */
export interface Filled {
  values: Record<string, string>;
  scopes: string[];
}

export function fillValues(g: LabGuide, i: LabInputs, answers: Answers): Filled {
  const scopes = scopesOf(g, answers);
  const values: Record<string, string> = {
    ...i,
    origin: originOf(i.redirectUri ?? ""),
    scopes: scopes.join(g.oauth?.scopeSeparator ?? " "),
    scopeList: scopes.map((s) => short(g, s)).join(", "),
    scopeNames: chosenScopes(g, answers)
      .map((o) => o.label)
      .join(", "),
    ...Object.fromEntries(
      g.questions.map((q) => [
        `answer_${q.id}`,
        q.options
          .filter((o) => answers[q.id]?.includes(o.value))
          .map((o) => o.text ?? o.label)
          .join(", "),
      ]),
    ),
    ...(i.domain ? { homepage: `https://${i.domain}`, privacyUrl: `https://${i.domain}/privacy` } : {}),
  };
  return { values, scopes };
}

/** Fill {{placeholders}} in step text, agent tasks and URLs. Unknown names are left as they are. */
export function fill(text: string, f: Filled): string {
  return text.replace(/\{\{(\w+)\}\}/g, (m, k: string) => f.values[k] ?? m);
}

export const short = (g: LabGuide, scope: string) =>
  g.oauth?.scopePrefix ? scope.replace(g.oauth.scopePrefix, "") : scope;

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
  key: string;
  title: string;
  /** Who it's for and what to do with it. */
  use: string;
  lang: "text" | "markdown" | "ts" | "python" | "bash" | "json";
  body: string;
  filename?: string;
}

export function codeArtifacts(g: LabGuide, f: Filled): Artifact[] {
  if (!g.oauth) return [];
  const stem = g.oauth.filename;
  return [
    {
      key: "code-ts",
      title: "TypeScript (Node 22.18+)",
      lang: "ts",
      filename: `${stem}.ts`,
      body: tsCode(g, f),
      use: `Run with \`node ${stem}.ts\`. Node runs TypeScript directly; no packages to install.`,
    },
    {
      key: "code-python",
      title: "Python 3",
      lang: "python",
      filename: `${stem.replace(/-/g, "_")}.py`,
      body: pyCode(g, f),
      use: `Run with \`python3 ${stem.replace(/-/g, "_")}.py\`. Standard library only.`,
    },
    {
      key: "code-curl",
      title: "curl",
      lang: "bash",
      filename: `${stem}.sh`,
      body: curlCode(g, f),
      use: "Each request by hand, to see exactly what goes over the wire.",
    },
  ];
}

/** The provider's endpoints with the reader's details filled in (e.g. a shop domain). */
function urls(o: OAuthSpec, f: Filled) {
  return {
    authorize: fill(o.authorize, f),
    token: fill(o.token, f),
    revoke: o.revoke ? fill(o.revoke, f) : undefined,
    api: o.firstCall ? fill(o.firstCall.url, f) : "",
  };
}

function tsCode(g: LabGuide, f: Filled): string {
  // Only called from codeArtifacts, after its check that the guide has an oauth block.
  const o = g.oauth!;
  const u = urls(o, f);
  const i = f.values;
  const { port, path, local } = listenPort(i.redirectUri);
  const ID = `${o.envPrefix}_CLIENT_ID`;
  const SECRET = `${o.envPrefix}_CLIENT_SECRET`;
  const params = o.authParams
    .map((p) => `\n  ${p.key}: ${JSON.stringify(p.value)},${p.comment ? ` // ${p.comment}` : ""}`)
    .join("");
  const pkceInit = o.pkce
    ? `// state protects against forged callbacks; PKCE (verifier/challenge) protects the code in transit.
const state = randomBytes(16).toString("hex");
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");`
    : `// state protects against forged callbacks.
const state = randomBytes(16).toString("hex");`;
  const pkceParams = o.pkce ? `\n  code_challenge: challenge,\n  code_challenge_method: "S256",` : "";
  const tokenHeaders = [
    `"Content-Type": ${o.tokenFormat === "json" ? `"application/json"` : `"application/x-www-form-urlencoded"`}`,
    ...(o.tokenAcceptJson ? [`Accept: "application/json"`] : []),
    ...(o.clientAuth === "basic"
      ? [`Authorization: \`Basic \${Buffer.from(\`\${CLIENT_ID}:\${CLIENT_SECRET}\`).toString("base64")}\``]
      : []),
  ].join(", ");
  const tokenFields =
    o.clientAuth === "body" ? "client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params" : "...params";
  const tokenBody =
    o.tokenFormat === "json" ? `JSON.stringify({ ${tokenFields} })` : `new URLSearchParams({ ${tokenFields} })`;
  const fc = o.firstCall;
  const apiStep = fc
    ? (() => {
        const apiHeaders = [
          fc.authHeader === "Authorization"
            ? "Authorization: `Bearer ${refreshed.access_token}`"
            : `${JSON.stringify(fc.authHeader)}: refreshed.access_token`,
          ...Object.entries(fc.headers).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`),
        ].join(", ");
        const apiInit = `${fc.method === "POST" ? `method: "POST", ` : ""}headers: { ${apiHeaders} }${fc.body ? `, body: ${JSON.stringify(fc.body)}` : ""}`;
        const fields = fc.fields.map((x) => `${x.split(".").at(-1)}: profile.${x.split(".").join("?.")}`).join(", ");
        return `    // 3. First API call: ${fc.label}.
    const api = await fetch(${JSON.stringify(u.api)}, { ${apiInit} });
    const profile = await api.json();
    console.log("3. ${fc.label}:", api.status, api.ok ? { ${fields} } : profile);
`;
      })()
    : `    // 3. Your first API call goes here: send the access token as "Authorization: Bearer <token>".
`;
  const tokenExtra = Object.entries(o.tokenParams)
    .map(([k, v]) => `, ${k}: ${JSON.stringify(v)}`)
    .join("");
  const shop = f.values.shop ?? "";
  const callbackChecks = [
    o.callbackHmac
      ? `    // ${g.provider} signs the callback: HMAC-SHA256 (hex) of the other parameters, sorted, keyed with the client secret.
    const signed = [...url.searchParams].filter(([k]) => k !== "hmac").sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const expected = createHmac("sha256", CLIENT_SECRET).update(signed.map(([k, v]) => \`\${k}=\${v}\`).join("&")).digest("hex");
    const hmac = url.searchParams.get("hmac") ?? "";
    if (hmac.length !== expected.length || !timingSafeEqual(Buffer.from(hmac), Buffer.from(expected))) throw new Error("hmac mismatch: ignore this callback");`
      : "",
    o.callbackShop
      ? `    const shop = url.searchParams.get("shop") ?? "";
    if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*\\.myshopify\\.com$/.test(shop) || shop !== ${JSON.stringify(shop)}) throw new Error(\`unexpected shop: \${shop}\`);`
      : "",
  ]
    .filter(Boolean)
    .map((x) => x + "\n")
    .join("");
  const cryptoImports = [
    o.pkce ? "createHash" : "",
    o.callbackHmac ? "createHmac" : "",
    "randomBytes",
    o.callbackHmac ? "timingSafeEqual" : "",
  ]
    .filter(Boolean)
    .join(", ");
  const refresh = o.refresh
    ? `    console.log("   Refresh token received:", Boolean(first.refresh_token), "(store it encrypted; it is the long-lived credential)");
    // 2. Refresh, as your agent will whenever the access token (${o.accessTokenLife}) expires.
    const refreshed = first.refresh_token ? await token({ grant_type: "refresh_token", refresh_token: first.refresh_token }) : first;
    console.log(${o.expiresIn ? `"2. Refreshed. New access token expires in", refreshed.expires_in, "s"` : `"2. Refreshed: new access and refresh tokens received (save both)."`});`
    : `    // 2. No refresh step: ${g.provider} issues no refresh token for this flow. Store the access token encrypted.
    const refreshed = first;`;
  return `// ${i.appName}: ${g.product} OAuth, end to end: consent → tokens${o.refresh ? " → refresh" : ""} → first API call.
// Set ${ID} and ${SECRET} in your shell first (never commit the secret), then:
//   node ${o.filename}.ts
import { createServer } from "node:http";
import { ${cryptoImports} } from "node:crypto";

const CLIENT_ID = process.env.${ID} ?? "";
const CLIENT_SECRET = process.env.${SECRET} ?? "";
if (!CLIENT_ID || !CLIENT_SECRET) throw new Error("Set ${ID} and ${SECRET}");

const REDIRECT_URI = ${JSON.stringify(i.redirectUri)}; // must match ${o.redirectLabel} exactly
${o.scopeParam ? `const SCOPES = ${JSON.stringify(f.scopes.join(o.scopeSeparator))};` : `// No scope parameter: ${o.scopeNote}`}

${pkceInit}

const auth = new URL(${JSON.stringify(u.authorize)});
auth.search = new URLSearchParams({
  client_id: CLIENT_ID,
  redirect_uri: REDIRECT_URI,
  response_type: "code",${o.scopeParam ? "\n  scope: SCOPES," : ""}${params}
  state,${pkceParams}
}).toString();

async function token(params: Record<string, string>) {
  const res = await fetch(${JSON.stringify(u.token)}, {
    method: "POST",
    headers: { ${tokenHeaders} },
    body: ${tokenBody},
  });
  const body = await res.json();
  if (${o.tokenAcceptJson ? "!res.ok || body.error" : "!res.ok"}) throw new Error(\`token endpoint: \${body.error}: \${body.error_description ?? ""}\`);
  return body as { access_token: string; refresh_token?: string; expires_in: number; scope: string };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", REDIRECT_URI);
  if (url.pathname !== ${JSON.stringify(path)}) return void res.writeHead(404).end();
  try {
    if (url.searchParams.get("error")) throw new Error(\`consent: \${url.searchParams.get("error")}\`);
    if (url.searchParams.get("state") !== state) throw new Error("state mismatch: ignore this callback");
${callbackChecks}    // 1. Exchange the one-time code for tokens.
    const first = await token({ grant_type: "authorization_code", code: url.searchParams.get("code") ?? "", redirect_uri: REDIRECT_URI${o.pkce ? ", code_verifier: verifier" : ""}${tokenExtra} });
    console.log(${o.grantedScope ? `"1. Code exchanged. Scopes granted:", first.scope` : `"1. Code exchanged."`});
${refresh}
${apiStep}    res.writeHead(200, { "Content-Type": "text/plain" }).end("Connected. You can close this tab; see the terminal.");
  } catch (e) {
    console.error(String(e));
    res.writeHead(400, { "Content-Type": "text/plain" }).end(String(e));
  } finally {
    // One callback only. closeAllConnections ends the browser's keep-alive
    // connection too, so the process exits now instead of answering a later run.
    server.close();
    server.closeAllConnections();
  }
});
${local ? `server.listen(${port}, () => console.log("Open this URL to connect:\\n" + auth.toString()));` : `// Your redirect URI is not on localhost: mount the handler above at ${path} in your web server.\nserver.listen(${port});\nconsole.log("Open this URL to connect:\\n" + auth.toString());`}
`;
}

function pyCode(g: LabGuide, f: Filled): string {
  // Only called from codeArtifacts, after its check that the guide has an oauth block.
  const o = g.oauth!;
  const u = urls(o, f);
  const i = f.values;
  const { port, path } = listenPort(i.redirectUri);
  const ID = `${o.envPrefix}_CLIENT_ID`;
  const SECRET = `${o.envPrefix}_CLIENT_SECRET`;
  const params = o.authParams
    .map((p) => `\n    ${JSON.stringify(p.key)}: ${JSON.stringify(p.value)},${p.comment ? `  # ${p.comment}` : ""}`)
    .join("");
  const pkceInit = o.pkce
    ? `\nverifier = secrets.token_urlsafe(32)
challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()`
    : "";
  const pkceParams = o.pkce ? `\n    "code_challenge": challenge,\n    "code_challenge_method": "S256",` : "";
  const fields =
    o.clientAuth === "body" ? `{"client_id": CLIENT_ID, "client_secret": CLIENT_SECRET, **params}` : "params";
  const data =
    o.tokenFormat === "json" ? `json.dumps(${fields}).encode()` : `urllib.parse.urlencode(${fields}).encode()`;
  const headers = [
    ...(o.tokenFormat === "json" ? [`"Content-Type": "application/json"`] : []),
    ...(o.tokenAcceptJson ? [`"Accept": "application/json"`] : []),
    ...(o.clientAuth === "basic"
      ? [`"Authorization": "Basic " + base64.b64encode(f"{CLIENT_ID}:{CLIENT_SECRET}".encode()).decode()`]
      : []),
  ];
  const req = headers.length
    ? `urllib.request.Request(${JSON.stringify(u.token)}, data=data, headers={${headers.join(", ")}})`
    : `urllib.request.Request(${JSON.stringify(u.token)}, data=data)`;
  const fc = o.firstCall;
  const apiHeaders = fc
    ? [
        fc.authHeader === "Authorization"
          ? `"Authorization": f"Bearer {fresh['access_token']}"`
          : `${JSON.stringify(fc.authHeader)}: fresh["access_token"]`,
        ...Object.entries(fc.headers).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`),
      ].join(", ")
    : "";
  const printFields = (fc?.fields ?? [])
    .map((x) => {
      const parts = x.split(".");
      const get = parts
        .map((k, n) => (n === parts.length - 1 ? `.get(${JSON.stringify(k)})` : `.get(${JSON.stringify(k)}, {})`))
        .join("");
      return `${JSON.stringify(parts.at(-1))}: p${get}`;
    })
    .join(", ");
  const pyTokenExtra = Object.entries(o.tokenParams)
    .map(([k, v]) => `, ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
    .join("");
  const pyChecks = [
    o.callbackHmac
      ? `            # ${g.provider} signs the callback: HMAC-SHA256 (hex) of the other parameters, sorted, keyed with the client secret.
            signed = "&".join(f"{k}={v}" for k, v in sorted(q.items()) if k != "hmac")
            expected = hmac.new(CLIENT_SECRET.encode(), signed.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(expected, q.get("hmac", "")):
                raise RuntimeError("hmac mismatch: ignore this callback")`
      : "",
    o.callbackShop
      ? `            shop = q.get("shop", "")
            if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9-]*\\.myshopify\\.com", shop) or shop != ${JSON.stringify(f.values.shop ?? "")}:
                raise RuntimeError(f"unexpected shop: {shop}")`
      : "",
  ]
    .filter(Boolean)
    .map((x) => x + "\n")
    .join("");
  const pyImports = [
    "base64",
    "hashlib",
    ...(o.callbackHmac ? ["hmac"] : []),
    "json",
    "os",
    ...(o.callbackShop ? ["re"] : []),
    "secrets",
    "urllib.error",
    "urllib.parse",
    "urllib.request",
  ].join(", ");
  const refresh = o.refresh
    ? `            print("   Refresh token received:", "refresh_token" in first, "(store it encrypted)")
            fresh = token({"grant_type": "refresh_token", "refresh_token": first["refresh_token"]}) if "refresh_token" in first else first
            print(${o.expiresIn ? `"2. Refreshed. New access token expires in", fresh["expires_in"], "s"` : `"2. Refreshed: new access and refresh tokens received (save both)."`})`
    : `            fresh = first  # no refresh token for this flow: store the access token encrypted`;
  return `# ${i.appName}: ${g.product} OAuth, end to end: consent -> tokens${o.refresh ? " -> refresh" : ""} -> first API call.
# Set ${ID} and ${SECRET} in your shell first (never commit the secret), then:
#   python3 ${o.filename.replace(/-/g, "_")}.py
import ${pyImports}
from http.server import BaseHTTPRequestHandler, HTTPServer

CLIENT_ID = os.environ["${ID}"]
CLIENT_SECRET = os.environ["${SECRET}"]
REDIRECT_URI = ${JSON.stringify(i.redirectUri)}  # must match ${o.redirectLabel} exactly
${o.scopeParam ? `SCOPES = ${JSON.stringify(f.scopes.join(o.scopeSeparator))}` : `# No scope parameter: ${o.scopeNote}`}

state = secrets.token_hex(16)${pkceInit}

auth_url = ${JSON.stringify(u.authorize)} + "?" + urllib.parse.urlencode({
    "client_id": CLIENT_ID,
    "redirect_uri": REDIRECT_URI,
    "response_type": "code",${o.scopeParam ? '\n    "scope": SCOPES,' : ""}${params}
    "state": state,${pkceParams}
})


def token(params):
    data = ${data}
    try:
        with urllib.request.urlopen(${req}) as r:
            ${
              o.errorsWith200
                ? `body = json.load(r)
        if "error" in body:  # ${g.provider} reports errors with HTTP 200
            raise RuntimeError(f"token endpoint: {body['error']}: {body.get('error_description', '')}")
        return body`
                : "return json.load(r)"
            }
    except urllib.error.HTTPError as e:
        body = json.load(e)
        raise RuntimeError(f"token endpoint: {body.get('error')}: {body.get('error_description', '')}")


class Callback(BaseHTTPRequestHandler):
    def log_message(self, *args):  # keep the one-time code out of the terminal log
        pass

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
${pyChecks}            first = token({"grant_type": "authorization_code", "code": q.get("code", ""), "redirect_uri": REDIRECT_URI${o.pkce ? `, "code_verifier": verifier` : ""}${pyTokenExtra}})
            print(${o.grantedScope ? `"1. Code exchanged. Scopes granted:", first["scope"]` : `"1. Code exchanged."`})
${refresh}
${
  fc
    ? `            req = urllib.request.Request(${JSON.stringify(u.api)}, ${fc.method === "POST" ? `method="POST", ` : ""}${fc.body ? `data=${JSON.stringify(fc.body)}.encode(), ` : ""}headers={${apiHeaders}})
            with urllib.request.urlopen(req) as r:
                p = json.load(r)
            print("3. ${fc.label}:", r.status, {${printFields}})
`
    : `            # 3. Your first API call goes here: send the access token as "Authorization: Bearer <token>".
`
}            self.send_response(200); self.end_headers(); self.wfile.write(b"Connected. See the terminal.")
        except Exception as e:  # noqa: BLE001
            print(e)
            self.send_response(400); self.end_headers(); self.wfile.write(str(e).encode())


print("Open this URL to connect:\\n" + auth_url)
HTTPServer(("localhost", ${port}), Callback).handle_request()
`;
}

function curlCode(g: LabGuide, f: Filled): string {
  // Only called from codeArtifacts, after its check that the guide has an oauth block.
  const o = g.oauth!;
  const u = urls(o, f);
  const i = f.values;
  const ID = `$${o.envPrefix}_CLIENT_ID`;
  const SECRET = `$${o.envPrefix}_CLIENT_SECRET`;
  const extra = o.authParams
    .filter((p) => p.curl)
    .map((p) => `&${p.key}=${encodeURIComponent(p.value)}`)
    .join("");
  const post = (pairs: [string, string][], out: string) => {
    const head = [
      `curl -s ${u.token}`,
      ...(o.tokenAcceptJson ? [`-H "Accept: application/json"`] : []),
      ...(o.clientAuth === "basic" ? [`-u "${ID}:${SECRET}"`] : []),
    ];
    const all: [string, string][] =
      o.clientAuth === "body" ? [pairs[0], ["client_id", ID], ["client_secret", SECRET], ...pairs.slice(1)] : pairs;
    const body =
      o.tokenFormat === "json"
        ? [
            `-H "Content-Type: application/json"`,
            `-d "$(jq -n ${all.map(([k, v]) => `--arg ${k} "${v}"`).join(" ")} '{${all.map(([k]) => `${k}: $${k}`).join(", ")}}')"`,
          ]
        : all.map(([k, v]) => `--data-urlencode "${k}=${v}"`);
    return `${[...head, ...body].join(" \\\n  ")} | ${out}`;
  };
  const tokenVar = o.refresh ? ".refresh_token" : ".access_token";
  const fc = o.firstCall;
  const authHeader =
    !fc || fc.authHeader === "Authorization"
      ? `-H "Authorization: Bearer $(jq -r .access_token tokens.json)"`
      : `-H "${fc.authHeader}: $(jq -r .access_token tokens.json)"`;
  const apiHeaders = [
    ...(fc?.method === "POST" ? ["-X POST"] : []),
    authHeader,
    ...Object.entries(fc?.headers ?? {}).map(([k, v]) => `-H "${k}: ${v}"`),
    ...(fc?.body ? [`-d ${shq(fc.body)}`] : []),
  ].join(" ");
  const n = o.refresh ? 4 : 3;
  return `# ${i.appName}: ${g.product} OAuth by hand. Set ${ID.slice(1)} and ${SECRET.slice(1)} first.
REDIRECT_URI=${shq(i.redirectUri)}
${o.scopeParam ? `SCOPES=${shq(f.scopes.join(o.scopeSeparator))}` : `# No scope parameter: ${o.scopeNote}`}

# 1. Open this URL and consent. The browser then shows "This site can't be reached" (nothing listens
#    on the redirect URI): that's expected. Copy the "code" parameter from the address bar.
echo "${u.authorize}?client_id=${ID}&redirect_uri=$(printf %s "$REDIRECT_URI" | jq -sRr @uri)&response_type=code${extra}${o.scopeParam ? `&scope=$(printf %s "$SCOPES" | jq -sRr @uri)` : ""}"
read -r -p "Paste the code: " CODE

# 2. Exchange the code for tokens (within a few minutes; codes are one-time).
${post(
  [
    ["code", "$CODE"],
    ["redirect_uri", "$REDIRECT_URI"],
    ["grant_type", "authorization_code"],
    ...Object.entries(o.tokenParams),
  ],
  `tee tokens.json | jq '{${[o.grantedScope ? "scope" : "", o.expiresIn ? "expires_in" : "", "has_refresh: (.refresh_token != null)"].filter(Boolean).join(", ")}}'`,
)}
${
  o.refresh
    ? `
# 3. Refresh.
${post(
  [
    ["refresh_token", "$(jq -r .refresh_token tokens.json)"],
    ["grant_type", "refresh_token"],
  ],
  o.expiresIn ? `jq '{expires_in}'` : `jq '{has_refresh: (.refresh_token != null)}'`,
)}
`
    : ""
}
${
  fc
    ? `# ${n}. First API call: ${fc.label}.
curl -s ${apiHeaders} ${u.api} | jq '{${fc.fields.map((x) => (x.includes(".") ? `${x.split(".").at(-1)}: .${x}` : x)).join(", ")}}'`
    : `# ${n}. Your first API call: send ${authHeader} with it.`
}
${u.revoke ? `\n# Done testing? Revoke the grant (expect HTTP 200), then delete tokens.json.\ncurl -s -o /dev/null -w "revoke: HTTP %{http_code}\\n" --data-urlencode "token=$(jq -r ${tokenVar} tokens.json)" ${u.revoke} && rm tokens.json\n` : ""}`;
}

const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** The guide's drafts, filled: {{field}} placeholders plus lists computed from the chosen scopes. */
export function textArtifact(key: string, g: LabGuide, f: Filled, answers: Answers): Artifact | undefined {
  const d = g.drafts.find((x) => x.key === key);
  if (!d) return undefined;
  const chosen = chosenScopes(g, answers);
  const levels = g.rating?.levels.map((l) => l.value) ?? [];
  const rank = (r?: string) => levels.indexOf(r ?? "");
  const top = levels.at(-1);
  const sh = (v: string) => short(g, v);
  const lists: Record<string, (arg?: number) => string> = {
    scopeShortList: () => chosen.map((s) => sh(s.value)).join(", "),
    scopeLabelList: () => chosen.map((s) => `${s.label} (\`${sh(s.value)}\`)`).join("; "),
    scopeConfigLines: () => chosen.map((s) => `  ${s.value}   (${s.rating})`).join("\n"),
    scopeDemoSteps: (start = 1) =>
      chosen.map((s, n) => `${start + n}. Show the feature that uses \`${sh(s.value)}\`: ${s.use}.`).join("\n"),
    afterScopeDemo: (start = 1) => String(start + chosen.length),
    scopeJustifications: () => {
      const all = g.questions.find((q) => q.id === g.rating?.question)?.options ?? [];
      return chosen
        .map((s) => {
          const narrower = all.filter(
            (o) => o.rating !== top && o.value !== s.value && rank(o.rating) < rank(s.rating),
          );
          return `${sh(s.value)} (${s.rating})
Feature: ${f.values.appName} ${f.values.purpose}. This feature ${s.use}.
Why narrower scopes are not enough: ${narrower.length ? narrower.map((x) => `${sh(x.value)} only ${x.use}`).join("; ") : `no narrower ${g.product} scope provides this access`}, which does not cover this feature.
Where it appears in the demo video: [timestamp]`;
        })
        .join("\n\n");
    },
  };
  const body = d.body.replace(/\{\{(\w+)(?::(\d+))?\}\}/g, (m, k: string, arg?: string) =>
    lists[k] ? lists[k](arg ? Number(arg) : undefined) : (f.values[k] ?? m),
  );
  return { key: d.key, lang: d.lang, title: d.title, use: d.use, body };
}
