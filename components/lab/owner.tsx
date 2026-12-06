import { Bot, Building2, Sparkles, User, Users } from "lucide-react";
import { cn } from "cn";
import type { LabOwner } from "@/lib/schema/guide-v2";

/** Stands for the guide's provider in the "provider" owner's label; replaced by `ownerLabel`. */
const PROVIDER = "{provider}";

/** An owner's label or lane name, with the provider named ("Google", "GitHub"). */
export const ownerLabel = (text: string, provider: string) => text.replace(PROVIDER, provider);

/** Owner labels, colours and icons: one vocabulary for the diagram, the timeline and the legend. */
export const OWNER: Record<LabOwner, { label: string; lane: string; Icon: typeof Bot; chip: string; node: string }> = {
  "done-for-you": {
    label: "Done for you",
    lane: "This guide",
    Icon: Sparkles,
    chip: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
    node: "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60",
  },
  "your-agent": {
    label: "Your agent can do this",
    lane: "Your agent",
    Icon: Bot,
    chip: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
    node: "border-violet-600 bg-violet-50 dark:bg-violet-950/60",
  },
  "you-only": {
    label: "Only you",
    lane: "You",
    Icon: User,
    chip: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    node: "border-amber-600 bg-amber-50 dark:bg-amber-950/60",
  },
  provider: {
    label: PROVIDER,
    lane: PROVIDER,
    Icon: Building2,
    chip: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
    node: "border-sky-600 bg-sky-50 dark:bg-sky-950/60",
  },
  "customer-admin": {
    label: "Customer's admin",
    lane: "Customer admin",
    Icon: Users,
    chip: "bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-100",
    node: "border-slate-500 bg-slate-50 dark:bg-slate-900",
  },
};

export function OwnerChip({ owner, provider, className }: { owner: LabOwner; provider: string; className?: string }) {
  const o = OWNER[owner];
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-medium", o.chip, className)}>
      <o.Icon className="size-3.5" aria-hidden="true" />
      {ownerLabel(o.label, provider)}
    </span>
  );
}
