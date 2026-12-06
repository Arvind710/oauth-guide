"use client";

import { MessageSquare } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { hasCopilot, openCopilot, subscribeCopilot } from "./copilot-bridge";

/** On a guide page: "Ask the copilot". Elsewhere: nothing (the header is the logo and the theme switch). */
export function HeaderActions() {
  const guide = useSyncExternalStore(subscribeCopilot, hasCopilot, () => false);
  if (!guide) return null;
  return (
    <Button type="button" size="sm" onClick={openCopilot}>
      <MessageSquare aria-hidden="true" className="size-4" /> Ask the copilot
    </Button>
  );
}
