import snapshot from "@/data/composio-managed.json";
import type { Claim } from "@/lib/schema/guide";

/**
 * Composio managed-auth snapshot (A11). Answers "is there a Composio-managed
 * OAuth app for this toolkit?" without a network call, citing the snapshot
 * date. The M3 file is a temporary five-toolkit subset (replaced in M5).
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
export const snapshotUrls = [snapshot.directory.url, snapshot.redirectUri.url];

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
            ? `Composio offers a managed OAuth app for ${status.name}, so you can connect users without your own app while prototyping; production branding, scopes or quota may still need your own app.`
            : `Composio has no managed OAuth app for ${status.name}: you must create your own OAuth app and add its credentials to a Composio auth config.`,
          tag: "S",
          sources: [source(snapshot.directory)],
        };
  const redirect: Claim = {
    ...base,
    id: "composio.redirect-uri",
    text: "Register the redirect URI shown in your Composio auth config (its oauth_redirect_uri field) in the provider's developer console; the two must match exactly.",
    tag: "S",
    sources: [source(snapshot.redirectUri)],
  };
  return { needOwnApp, redirect };
}
