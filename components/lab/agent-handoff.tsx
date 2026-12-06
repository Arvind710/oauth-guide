"use client";

import { Bot, Check, ChevronDown, Copy, ExternalLink, Plug, Terminal } from "lucide-react";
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
import { claudeCodeCommand, mcpAsk } from "@/lib/lab/handoff";
import { openPromptIn } from "@/lib/share";

/**
 * "Hand this to your agent", for any agent: copy the task for any chat,
 * browser or coding agent; open it in an assistant; run it in Claude Code;
 * or have an agent connected over MCP fetch it by step.
 */
export function AgentHandoff({ task, slug, stepId }: { task: string; slug: string; stepId: string }) {
  const [status, setStatus] = useState<string | null>(null);
  async function copy(what: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(`${what} copied`);
    } catch {
      setStatus("Copy failed");
    }
    setTimeout(() => setStatus(null), 2000);
  }
  return (
    <div className="mt-3 max-w-prose rounded-md border border-violet-300 bg-violet-50/60 p-3 dark:border-violet-900 dark:bg-violet-950/30">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Bot className="size-4" aria-hidden="true" />
        Hand this to your agent
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        For any agent that can use your signed-in browser (Claude in Chrome, ChatGPT agent, a Playwright MCP…), or your
        coding agent for code steps. It stops for the parts only you should do.
      </p>
      <pre className="mt-2 overflow-auto rounded bg-background p-2 font-mono text-xs whitespace-pre-wrap">{task}</pre>
      <div className="mt-2 inline-flex items-center">
        <Button type="button" size="sm" variant="outline" className="rounded-r-none" onClick={() => copy("Task", task)}>
          {status ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span aria-live="polite">{status ?? "Copy task"}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-l-none border-l-0 px-2"
              aria-label="Other ways to send this task to your agent"
            >
              <ChevronDown aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-80">
            <DropdownMenuLabel className="text-xs text-muted-foreground">Send to your agent</DropdownMenuLabel>
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => copy("Task", task)}>
                <Copy aria-hidden="true" />
                <span>
                  Copy as a prompt
                  <span className="block text-xs text-muted-foreground">
                    Paste into any chat, browser or coding agent
                  </span>
                </span>
              </DropdownMenuItem>
              {openPromptIn(task)
                .filter((l) => l.name !== "Perplexity")
                .map((l) => (
                  <DropdownMenuItem key={l.name} asChild>
                    <a href={l.href} target="_blank" rel="noopener noreferrer">
                      <ExternalLink aria-hidden="true" /> Open in {l.name}
                    </a>
                  </DropdownMenuItem>
                ))}
              <DropdownMenuItem onSelect={() => copy("Command", claudeCodeCommand(task))}>
                <Terminal aria-hidden="true" />
                <span>
                  Copy as a Claude Code command
                  <span className="block text-xs text-muted-foreground">Runs the task in your terminal agent</span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => copy("Request", mcpAsk(slug, stepId))}>
                <Plug aria-hidden="true" />
                <span>
                  Agent connected over MCP: copy the request
                  <span className="block text-xs text-muted-foreground">
                    It fetches this step with get_setup_tasks. Connect it from the share menu.
                  </span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
