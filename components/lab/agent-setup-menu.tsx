"use client";

import { Bot, Check, ChevronDown, Copy, Download, FileText, Plug } from "lucide-react";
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
import { mcpAsk } from "@/lib/lab/handoff";
import { renderLabMarkdown } from "@/lib/lab/markdown";
import { mcpConnect } from "@/lib/share";
import { useLab } from "./lab-context";

/**
 * "Hand the setup to your agent": the whole runbook for the developer's
 * answers (any agent), or the MCP connection for a coding agent. Per-step
 * tasks stay on each step.
 */
export function AgentSetupMenu() {
  const { guide, choice, inputs } = useLab();
  const [status, setStatus] = useState<string | null>(null);
  const origin = () => window.location.origin;
  const runbook = () =>
    renderLabMarkdown(guide, choice, inputs, { url: `${origin()}/guides/${guide.slug}`, runbook: true });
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
  function download() {
    const url = URL.createObjectURL(new Blob([runbook()], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${guide.slug}-agent-runbook.md` });
    a.click();
    URL.revokeObjectURL(url);
    done("Runbook downloaded");
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          {status ? <Check aria-hidden="true" /> : <Bot aria-hidden="true" />}
          <span aria-live="polite">{status ?? "Hand the setup to your agent"}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Any agent</DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={download}>
            <Download aria-hidden="true" />
            <span>
              Download the agent runbook
              <span className="block text-xs text-muted-foreground">
                Every step and task for your answers, with the points where it must stop for you.
              </span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => copy("Runbook", runbook)}>
            <Copy aria-hidden="true" /> Copy the agent runbook
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`/guides/${guide.slug}.md`}>
              <FileText aria-hidden="true" /> Markdown version of this guide (for agents)
            </a>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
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
          <DropdownMenuItem onSelect={() => copy("MCP URL", () => mcpConnect(origin()).url)}>
            <Plug aria-hidden="true" /> Copy MCP server URL
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => copy("Request", () => mcpAsk(guide.slug))}>
            <Plug aria-hidden="true" />
            <span>
              Then copy what to ask it
              <span className="block text-xs text-muted-foreground">It fetches the steps with get_setup_tasks</span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
