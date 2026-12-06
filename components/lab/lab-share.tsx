"use client";

import { Check, ChevronDown, Copy, ExternalLink, Link2, Share2 } from "lucide-react";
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
import { renderLabMarkdown } from "@/lib/lab/markdown";
import { openInLinks } from "@/lib/share";
import { useLab } from "./lab-context";

/**
 * The share menu for a timeline guide. "Copy link" is the common share; the
 * menu copies the page as Markdown or a link that restores your progress, and
 * opens the guide in an assistant. Agent-only items (the Markdown version, MCP)
 * are under "Hand the setup to your agent".
 */
export function LabShare() {
  const { guide, choice, inputs, shareUrl } = useLab();
  const [status, setStatus] = useState<string | null>(null);
  const origin = () => window.location.origin;
  const pageUrl = () => `${origin()}/guides/${guide.slug}`;
  const mdPath = `/guides/${guide.slug}.md`;
  const page = () => renderLabMarkdown(guide, choice, inputs, { url: pageUrl() });

  async function copy(what: string, value: () => string) {
    try {
      await navigator.clipboard.writeText(value());
      setStatus(`${what} copied`);
    } catch {
      setStatus("Copy failed");
    }
    setTimeout(() => setStatus(null), 2000);
  }

  return (
    <div className="inline-flex items-center">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-r-none"
        onClick={() => copy("Link", pageUrl)}
      >
        {status ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
        <span aria-live="polite">{status ?? "Copy link"}</span>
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
            <DropdownMenuItem onSelect={() => copy("Page", page)}>
              <Copy aria-hidden="true" />
              <span>
                Copy page as Markdown
                <span className="block text-xs text-muted-foreground">With your answers and app details</span>
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copy("Link", shareUrl)}>
              <Share2 aria-hidden="true" />
              <span>
                Copy link with my progress
                <span className="block text-xs text-muted-foreground">
                  Opens with your answers and ticked steps, on another device or for a teammate
                </span>
              </span>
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
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
