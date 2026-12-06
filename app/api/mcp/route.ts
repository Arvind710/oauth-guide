import { createMcpHandler } from "mcp-handler";
import {
  findErrorTool,
  generateGuideTool,
  getGuideTool,
  getSetupTasksTool,
  listGuidesTool,
  MCP_INSTRUCTIONS,
  McpInputs,
  type McpEnv,
} from "@/lib/mcp/tools";
import { siteUrl } from "@/lib/site";
import { store } from "@/lib/store";

/**
 * /api/mcp: the MCP server (A30) over stateless Streamable HTTP, using
 * mcp-handler (Q4, M7). Reads are open; generate_guide counts as a
 * generation. A started run continues in `after()`, hence the duration.
 */
export const maxDuration = 300;

const env = (req?: Request): McpEnv => ({ store: store(), base: siteUrl(), headers: req?.headers ?? new Headers() });
const READ = { readOnlyHint: true, openWorldHint: false };

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      "list_guides",
      {
        title: "List guides",
        description: "Every guide: slug, product, pattern, URL and Markdown URL.",
        inputSchema: McpInputs.list_guides,
        annotations: READ,
      },
      async (_args, ctx) => listGuidesTool(env(ctx.http?.req)),
    );
    server.registerTool(
      "get_guide",
      {
        title: "Get a guide",
        description: "One guide as Markdown (default) or JSON, with evidence tags and sources.",
        inputSchema: McpInputs.get_guide,
        annotations: READ,
      },
      async (args, ctx) => getGuideTool(args, env(ctx.http?.req)),
    );
    server.registerTool(
      "find_error",
      {
        title: "Find an OAuth error",
        description: "Look up a pasted OAuth error across all guides: cause and recovery.",
        inputSchema: McpInputs.find_error,
        annotations: READ,
      },
      async (args, ctx) => findErrorTool(args, env(ctx.http?.req)),
    );
    server.registerTool(
      "get_setup_tasks",
      {
        title: "Get setup tasks",
        description:
          "The ordered setup steps of a timeline guide for one path, filled with the developer's details: owner, actions, agent task and stop points.",
        inputSchema: McpInputs.get_setup_tasks,
        annotations: READ,
      },
      async (args, ctx) => getSetupTasksTool(args, env(ctx.http?.req)),
    );
    server.registerTool(
      "generate_guide",
      {
        title: "Generate a guide",
        description: "Research an app with no guide (about 2 minutes, rate-limited). Returns a run URL at once.",
        inputSchema: McpInputs.generate_guide,
        annotations: { readOnlyHint: false, openWorldHint: true, idempotentHint: true },
      },
      async (args, ctx) => generateGuideTool(args, env(ctx.http?.req)),
    );
  },
  { serverInfo: { name: "oauth-path", version: "1.0.0" }, instructions: MCP_INSTRUCTIONS },
);

export { handler as GET, handler as POST, handler as DELETE };
