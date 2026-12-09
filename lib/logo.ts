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
