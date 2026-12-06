import type { LabGuide } from "@/lib/schema/guide-v2";

/**
 * The "another path" note for a provider whose MCP server lets clients register
 * themselves (A40). Wording is fixed here, not written by the model: the only
 * facts are what the probe read. Null when there is nothing to show.
 */
export function mcpPath(g: LabGuide): { title: string; body: string; caveats: string[]; source: string } | null {
  const m = g.mcp;
  if (!m?.registrationEndpoint) return null;
  const host = new URL(m.server).host;
  return {
    title: "Your agent may not need its own OAuth app",
    body: `${g.provider} runs an MCP server (${m.server}). Its OAuth metadata lists a client registration endpoint, so an agent that connects through MCP can register itself when a user connects: no app to create in a console, and no review for that path. Checked by our probe of ${host} on ${m.checkedOn}.`,
    caveats: [
      "It only gives your agent the MCP server's tools, not the full API.",
      "Users see the name your agent registers under on the consent screen.",
      `Workspace admins and ${g.provider}'s terms may limit such connections; check both before building on it.`,
      "Need the full API or your own branding? Follow the steps below.",
    ],
    source: m.source,
  };
}
