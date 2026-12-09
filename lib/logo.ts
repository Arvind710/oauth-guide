/**
 * App logos (A44). A guide knows its app's product name and a domain (the
 * provider's developer-docs host); this turns them into a logo key that
 * /api/logo/{key} serves. Google products share google.com's icon, so they
 * use Google's own product icons; a few Microsoft products have their own
 * site. Everything else uses the icon of its registrable domain. No key, or a
 * logo that fails to load, shows the product's first letter instead.
 */

/** Google product → name of its icon on gstatic.com. */
const GOOGLE: Record<string, string> = {
  gmail: "gmail",
  "google drive": "drive",
  "google calendar": "calendar",
  "google sheets": "sheets",
  "google docs": "docs",
  "google slides": "slides",
  "google forms": "forms",
  "google meet": "meet",
  "google chat": "chat",
  "google keep": "keep",
  "google contacts": "contacts",
  "google tasks": "tasks",
  "google photos": "photos",
  "google analytics": "analytics",
  "google ads": "ads",
  "google cloud": "cloud",
  youtube: "youtube",
};
/** Icons published in Google's 2020 style; the others only in the older one. */
const GOOGLE_2020 = new Set([
  "gmail",
  "drive",
  "calendar",
  "sheets",
  "docs",
  "slides",
  "forms",
  "meet",
  "chat",
  "keep",
]);

/** Products whose own site has their icon, where the docs host would give the company's. */
const SITE: Record<string, string> = {
  "microsoft teams": "teams.microsoft.com",
  teams: "teams.microsoft.com",
  outlook: "outlook.com",
  "microsoft outlook": "outlook.com",
  "outlook calendar": "outlook.com",
  "outlook mail": "outlook.com",
  snapchat: "snapchat.com",
};

const HOST = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

const norm = (product: string) =>
  product
    .toLowerCase()
    .replace(/\b(admin )?api$/, "")
    .replace(/\s+/g, " ")
    .trim();

/** The registrable domain of a host: its last two labels, or three under co/com/org/net/ac/gov (example.co.uk). */
export function registrableDomain(host: string | undefined): string | undefined {
  const h = host?.toLowerCase().trim().replace(/\.$/, "");
  if (!h || !HOST.test(h)) return undefined;
  const parts = h.split(".");
  const n = parts.length >= 3 && /^(co|com|org|net|ac|gov)$/.test(parts.at(-2)!) ? 3 : 2;
  return parts.slice(-n).join(".");
}

/** The logo key for an app: "g-gmail" for a Google product, else a domain; undefined when there is none. */
/**
 * Sites that host other companies' docs or code. When an app's developer docs live on one of these
 * (Airtable's OAuth example is on github.com), the host is not the app's brand.
 */
const HOSTING = new Set([
  "github.com",
  "github.io",
  "gitlab.com",
  "bitbucket.org",
  "readme.io",
  "gitbook.io",
  "gitbook.com",
  "medium.com",
  "stoplight.io",
  "postman.com",
  "notion.site",
  "apiary.io",
  "swaggerhub.com",
  "netlify.app",
  "vercel.app",
  "stackoverflow.com",
  "stackexchange.com",
  "reddit.com",
  "ycombinator.com",
  "youtube.com",
  "dev.to",
]);

export const isHostingSite = (host: string | undefined) => HOSTING.has(registrableDomain(host) ?? "");

/**
 * The domain whose icon stands for the app: its docs host, unless that host is a hosting site and the
 * app is not that site; then the brand domain the guide's own sources cite most (none: the letter).
 */
export function brandDomain(
  product: string,
  host: string | undefined,
  citedUrls: readonly string[],
): string | undefined {
  const h = host && host !== "unknown" ? host : undefined;
  const reg = registrableDomain(h);
  const name = norm(product).replace(/[^a-z0-9]/g, "");
  if (h && (!isHostingSite(h) || (reg && name.startsWith(reg.split(".")[0])))) return h;
  const count = new Map<string, number>();
  for (const u of citedUrls) {
    let d: string | undefined;
    try {
      d = registrableDomain(new URL(u).host);
    } catch {
      continue;
    }
    if (d && !HOSTING.has(d) && !d.startsWith("oauth-guide")) count.set(d, (count.get(d) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function logoKey(app: { product: string; domain?: string }): string | undefined {
  const p = norm(app.product);
  if (GOOGLE[p]) return `g-${GOOGLE[p]}`;
  if (SITE[p]) return SITE[p];
  return registrableDomain(app.domain);
}

export const logoSrc = (key: string) => `/api/logo/${key}`;

/** Where the server fetches a key's icon; undefined for anything that isn't a valid key. */
export function upstreamFor(key: string): string | undefined {
  const g = /^g-([a-z]+)$/.exec(key)?.[1];
  if (g) {
    if (!Object.values(GOOGLE).includes(g)) return undefined;
    return `https://www.gstatic.com/images/branding/product/2x/${g}${GOOGLE_2020.has(g) ? "_2020q4" : ""}_48dp.png`;
  }
  if (!HOST.test(key)) return undefined;
  return `https://www.google.com/s2/favicons?domain=${key}&sz=128`;
}
