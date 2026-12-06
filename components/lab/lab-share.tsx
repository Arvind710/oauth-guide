"use client";

import { Check, ChevronDown, Copy, Download, ExternalLink, FileText, Link2, Plug } from "lucide-react";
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
import { mcpConnect, openInLinks } from "@/lib/share";
import { useLab } from "./lab-context";

/**
 * The share menu for a timeline guide, like the v1 menu: "Copy page" copies
 * the guide as Markdown for your path and details; the menu adds links, Open
 * in an assistant, the agent runbook, and connecting a coding agent over MCP.
 */
export function LabShare() {
  const { guide, choice, inputs } = useLab();
  const [status, setStatus] = useState<string | null>(null);
  const origin = () => window.location.origin;
  const pageUrl = () => `${origin()}/lab/${guide.slug}`;
  const mdPath = `/lab/${guide.slug}.md`;
  const page = () => renderLabMarkdown(guide, choice, inputs, { url: pageUrl() });
  const runbook = () => renderLabMarkdown(guide, choice, inputs, { url: pageUrl(), runbook: true });

  async function copy(what: string, value: () => string) {
    try {
      await navigator.clipboard.writeText(value());
      setStatus(`${what} copied`);
    } catch {
      setStatus("Copy failed");
    }
    setTimeout(() => setStatus(null), 2000);
  }
  function download() {
    const url = URL.createObjectURL(new Blob([runbook()], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${guide.slug}-agent-runbook.md` });
    a.click();
    URL.revokeObjectURL(url);
    setStatus("Runbook downloaded");
    setTimeout(() => setStatus(null), 2000);
  }

  return (
    <div className="inline-flex items-center">
      <Button type="button" size="sm" variant="outline" className="rounded-r-none" onClick={() => copy("Page", page)}>
        {status ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        <span aria-live="polite">{status ?? "Copy page"}</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-l-none border-l-0 px-2"
            aria-label="More ways to share"
          >
            <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-80">
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => copy("Link", pageUrl)}>
              <Link2 aria-hidden="true" /> Copy link
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copy("Page", page)}>
              <Copy aria-hidden="true" />
              <span>
                Copy page as Markdown
                <span className="block text-xs text-muted-foreground">With your answers and app details</span>
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={mdPath}>
                <FileText aria-hidden="true" /> View as Markdown
              </a>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">Open in an assistant</DropdownMenuLabel>
          <DropdownMenuGroup>
            {(typeof window === "undefined" ? [] : openInLinks(`${origin()}${mdPath}`)).map((l) => (
              <DropdownMenuItem key={l.name} asChild>
                <a href={l.href} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" /> Open in {l.name}
                </a>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">Hand the setup to your agent</DropdownMenuLabel>
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={download}>
              <Download aria-hidden="true" />
              <span>
                Download the agent runbook
                <span className="block text-xs text-muted-foreground">
                  Every step and task you need, with the points where it must stop for you. Works with any agent.
                </span>
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copy("Runbook", runbook)}>
              <Copy aria-hidden="true" /> Copy the agent runbook
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Connect your coding agent (MCP)
          </DropdownMenuLabel>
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
    </div>
  );
}
