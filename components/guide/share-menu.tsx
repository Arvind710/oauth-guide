"use client";

import { Check, ChevronDown, Copy, ExternalLink, FileText, Link2, Plug } from "lucide-react";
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
import { markdownUrl, mcpConnect, openInLinks } from "@/lib/share";

/**
 * The share menu (A29), modelled on Composio's docs page menu: "Copy page"
 * copies the Markdown; the menu holds links, Markdown, Open in an assistant,
 * and connecting a coding agent over MCP.
 */
export function ShareMenu({
  siteUrl,
  slug,
  version,
  permalink,
}: {
  siteUrl: string;
  slug: string;
  version: string;
  /** On a version permalink, Markdown and "copy link" refer to that version. */
  permalink: boolean;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const latestUrl = `${siteUrl}/guides/${slug}`;
  const versionUrl = `${siteUrl}/guides/${slug}/v/${version}`;
  const md = markdownUrl(siteUrl, slug, permalink ? version : undefined);
  const mdPath = `/guides/${slug}.md${permalink ? `?v=${version}` : ""}`;
  const mcp = mcpConnect(siteUrl);

  async function copy(what: string, value: string | (() => Promise<string>)) {
    try {
      await navigator.clipboard.writeText(typeof value === "string" ? value : await value());
      setStatus(`${what} copied`);
    } catch {
      setStatus("Copy failed");
    }
    setTimeout(() => setStatus(null), 2000);
  }
  const markdown = async () => {
    const res = await fetch(mdPath);
    if (!res.ok) throw new Error(String(res.status));
    return res.text();
  };

  return (
    <div className="inline-flex items-center">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-r-none"
        onClick={() => copy("Page", markdown)}
      >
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
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => copy("Link", latestUrl)}>
              <Link2 aria-hidden="true" /> Copy link (always the latest)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copy("Version link", versionUrl)}>
              <Link2 aria-hidden="true" /> Copy link to this version
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copy("Page", markdown)}>
              <Copy aria-hidden="true" /> Copy page as Markdown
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
            {openInLinks(md).map((l) => (
              <DropdownMenuItem key={l.name} asChild>
                <a href={l.href} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" /> Open in {l.name}
                </a>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Connect your coding agent (MCP)
          </DropdownMenuLabel>
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => copy("MCP URL", mcp.url)}>
              <Plug aria-hidden="true" /> Copy MCP server URL
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copy("Command", mcp.claudeCode)}>
              <Plug aria-hidden="true" /> Claude Code: copy the add command
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copy("MCP config", mcp.config)}>
              <Plug aria-hidden="true" />
              <span>
                Copy MCP config (JSON)
                <span className="block text-xs text-muted-foreground">
                  VS Code: .mcp.json · Cursor: ~/.cursor/mcp.json
                </span>
              </span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
