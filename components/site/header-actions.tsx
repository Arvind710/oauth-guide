"use client";

import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { AgentMenu } from "./agent-menu";
import { hasCopilot, openCopilot, subscribeCopilot } from "./copilot-bridge";

/** On a guide page: "Ask the copilot". Elsewhere: How it was built and the agent menu. */
export function HeaderActions() {
  const guide = useSyncExternalStore(subscribeCopilot, hasCopilot, () => false);
  if (guide)
    return (
      <Button type="button" size="sm" onClick={openCopilot}>
        <MessageSquare aria-hidden="true" className="size-4" /> Ask the copilot
      </Button>
    );
  return (
    <>
      <Link href="/how-it-was-built" className="rounded px-2 py-1 text-muted-foreground hover:text-foreground">
        How it was built
      </Link>
      <AgentMenu />
    </>
  );
}
