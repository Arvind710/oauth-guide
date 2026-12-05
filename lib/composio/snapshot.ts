import snapshot from "@/data/composio-managed.json";
import type { Claim } from "@/lib/schema/guide";

/**
 * Composio managed-auth snapshot (A11). Answers "is there a Composio-managed
 * OAuth app for this toolkit?" without a network call, citing the snapshot
 * date. Refreshed by `pnpm refresh-composio`.
 */
export interface ToolkitStatus {
  slug: string;
  name?: string;
  managed: boolean | "unknown";
}

type Toolkits = Record<string, { name: string; managed: boolean }>;
const toolkits = snapshot.toolkits as Toolkits;

export const snapshotDate = snapshot.fetchedOn;

/** Directory totals (managed vs bring-your-own), cited on the home page primer (A25). */
export const directory = snapshot.directory;

/** URLs the snapshot cites; they count as "seen" for INV-4. */
export const snapshotUrls = [
  snapshot.directory.url,
  snapshot.redirectUri.url,
  snapshot.callback.url,
  ...Object.values(snapshot.toolkitPages as Record<string, { url: string }>).map((p) => p.url),
];

const pages = snapshot.toolkitPages as Record<string, { url: string; callbacks: string[] }>;

export function toolkitStatus(slug: string): ToolkitStatus {
  const t = toolkits[slug];
  return t ? { slug, name: t.name, managed: t.managed } : { slug, managed: "unknown" };
}

/** Find a toolkit slug by exact slug or display name (case-insensitive). */
export function findToolkit(query: string): string | undefined {
  const q = query.trim().toLowerCase();
  return Object.entries(toolkits).find(([slug, t]) => slug === q || t.name.toLowerCase() === q)?.[0];
}

const source = (s: { url: string; title: string; quote: string }) => ({
  url: s.url,
  title: s.title,
  quote: s.quote,
  retrievedAt: snapshot.fetchedOn,
});

/** Claims for the "Do you need your own app?" and Composio sections. */
export function composioClaims(status: ToolkitStatus): { needOwnApp: Claim; redirect: Claim } {
  const base = { lastChecked: snapshot.fetchedOn, check: { status: "confirmed" as const } };
  const needOwnApp: Claim =
    status.managed === "unknown"
      ? {
          ...base,
          id: "composio.managed",
          text: `This app is not in the snapshot of Composio's managed-auth directory used here (taken ${snapshot.fetchedOn}); check the directory before creating your own OAuth app.`,
          tag: "?",
          sources: [source(snapshot.directory)],
          check: { status: "unknown" },
        }
      : {
          ...base,
          id: "composio.managed",
          text: status.managed
            ? `Composio lists ${status.name} under managed OAuth, so it can provide the OAuth app your users authorize: you don't need to register your own or supply a client ID and secret to connect users.`
            : `Composio has no managed OAuth app for ${status.name}: you must create your own OAuth app and add its credentials to a Composio auth config.`,
          tag: "S",
          sources: [source(snapshot.directory)],
        };
  const { uri, legacyUri } = snapshot.callback;
  const page = pages[status.slug];
  const pageLegacy = page?.callbacks.includes(legacyUri) && !page.callbacks.includes(uri);
  const redirect: Claim = {
    ...base,
    id: "composio.redirect-uri",
    text:
      `Register ${uri} as the redirect URI in the provider's developer console and set the same URL as oauth_redirect_uri in your Composio auth config; the two must match exactly.` +
      (pageLegacy
        ? ` Composio's ${status.name ?? status.slug} toolkit page shows the legacy callback ${legacyUri}, which still works if you use it in both places.`
        : ` Some toolkit defaults use the legacy callback ${legacyUri}; don't rely on a default that differs from what you registered.`),
    tag: "S",
    sources: [
      source(snapshot.callback),
      ...(pageLegacy && page
        ? [
            {
              url: page.url,
              title: `Composio ${status.name ?? status.slug} toolkit page`,
              quote: legacyUri,
              retrievedAt: snapshot.fetchedOn,
            },
          ]
        : []),
    ],
  };
  return { needOwnApp, redirect };
}
