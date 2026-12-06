"use client";

import { Bot, Check, ChevronDown, Copy, FileText, Plug } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { mcpConnect } from "@/lib/share";

/** What to ask a coding agent once the MCP server is connected. */
export const SITE_ASK =
  "Use the oauth-path MCP tools to set up OAuth for <app> in this project: list_guides to find its guide (generate_guide if there isn't one), then get_setup_tasks, and do the steps you can, in order. Stop at every step only I can do.";

/**
 * "Use with your agent": the site-wide way in for coding agents. Connect over
 * MCP (Claude Code command or a JSON config), read every guide as Markdown
 * through llms.txt, and copy what to ask. Per-guide runbooks stay on each guide.
 */
export function AgentMenu() {
  const [status, setStatus] = useState<string | null>(null);
  const origin = () => window.location.origin;
  const done = (s: string) => {
    setStatus(s);
    setTimeout(() => setStatus(null), 2000);
  };
  async function copy(what: string, value: () => string) {
    try {
      await navigator.clipboard.writeText(value());
      done(`${what} copied`);
    } catch {
      done("Copy failed");
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="outline" aria-label="Use with your agent">
          {status ? <Check aria-hidden="true" /> : <Bot aria-hidden="true" />}
          <span aria-live="polite" className="hidden sm:inline">
            {status ?? "Use with your agent"}
          </span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Connect your coding agent (MCP)</DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => copy("Command", () => mcpConnect(origin()).claudeCode)}>
            <Plug aria-hidden="true" /> Claude Code: copy the add command
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => copy("MCP config", () => mcpConnect(origin()).config)}>
            <Plug aria-hidden="true" />
            <span>
              Copy MCP config (JSON)
              <span className="block text-xs text-muted-foreground">
                VS Code: .mcp.json · Cursor: ~/.cursor/mcp.json · any MCP client
              </span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => copy("Request", () => SITE_ASK)}>
            <Copy aria-hidden="true" />
            <span>
              Then copy what to ask it
              <span className="block text-xs text-muted-foreground">
                It finds the guide and stops wherever only you can act
              </span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">Any agent</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <a href="/llms.txt">
            <FileText aria-hidden="true" />
            <span>
              llms.txt
              <span className="block text-xs text-muted-foreground">
                Every guide as Markdown, for agents that read the web
              </span>
            </span>
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
