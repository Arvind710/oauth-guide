"use client";

import { PanelLeftOpen } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import dynamic from "next/dynamic";
import { useLab } from "./lab-context";
import { LabToc } from "./lab-toc";

// The copilot starts closed and renders nothing until opened: load its code then, not with the page.
const LabCopilotDock = dynamic(() => import("./lab-copilot").then((m) => m.LabCopilotDock), { ssr: false });

/**
 * The page's columns: "On this page" · the guide · the copilot. Either side
 * panel can be closed (the choice is remembered), and the guide takes the room.
 */
const COLS = {
  both: "lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_19rem]",
  toc: "lg:grid-cols-[13rem_minmax(0,1fr)]",
  copilot: "xl:grid-cols-[minmax(0,1fr)_19rem]",
  none: "",
};

export function LabLayout({ children }: { children: ReactNode }) {
  const { tocOpen, setTocOpen, copilotOpen } = useLab();
  const cols = tocOpen ? (copilotOpen ? COLS.both : COLS.toc) : copilotOpen ? COLS.copilot : COLS.none;
  return (
    <div data-lab-guide="" className={cn("mx-auto grid max-w-[90rem] gap-8 px-4 py-8 sm:px-6", cols)}>
      {tocOpen && <LabToc />}
      <article className="min-w-0">
        {!tocOpen && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mb-2 hidden -ml-2 text-muted-foreground lg:inline-flex"
            onClick={() => setTocOpen(true)}
          >
            <PanelLeftOpen aria-hidden="true" /> On this page
          </Button>
        )}
        {children}
      </article>
      {copilotOpen && <LabCopilotDock />}
    </div>
  );
}
