import { cn } from "cn";
import { TAG_LABEL } from "@/lib/render/labels";
import type { Tag } from "@/lib/schema/guide";

/** Colour per evidence tag. Text stays readable in both themes (WCAG AA). */
const TAG_STYLE: Record<Tag, string> = {
  T: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  "T-probe": "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200",
  S: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  R: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  I: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  "?": "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
};

export function TagChip({ tag, className }: { tag: Tag; className?: string }) {
  return (
    <abbr
      title={TAG_LABEL[tag]}
      className={cn(
        "inline-flex h-5 items-center rounded px-1.5 font-mono text-[11px] font-semibold no-underline",
        TAG_STYLE[tag],
        className,
      )}
    >
      <span aria-hidden="true">{tag}</span>
      <span className="sr-only">Evidence: {TAG_LABEL[tag]}</span>
    </abbr>
  );
}
