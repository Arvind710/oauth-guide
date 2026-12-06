/**
 * Ways to hand a task to whatever agent the developer uses: any chat or
 * browser agent (copy, or open in an assistant), a terminal agent (a Claude
 * Code command), or an agent already connected to this site's MCP server.
 */

/** POSIX single-quoting: safe for any text, including quotes and newlines. */
export const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export const claudeCodeCommand = (task: string) => `claude ${shellQuote(task)}`;

/** What to say to an agent connected to the oauth-guide MCP server. */
export const mcpAsk = (slug: string, stepId?: string) =>
  stepId
    ? `Use the oauth-guide MCP tool get_setup_tasks for "${slug}" and do step "${stepId}" for me. Stop where it says only I can act.`
    : `Use the oauth-guide MCP tool get_setup_tasks for "${slug}" and work through the steps your agent can do, in order. Stop at every step only I can do.`;
