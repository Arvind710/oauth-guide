import { Fragment } from "react";
import { resolveLink } from "@/lib/built/markdown";

/**
 * Renders the inline Markdown the docs use (bold, italic, code, links) as
 * React elements. No HTML is passed through: everything else is plain text.
 */
const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|(?<![\w*])_[^_]+_(?!\w))/g;

export function MdInline({ text, doc }: { text: string; doc: string }) {
  const parts = text.split(TOKEN);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{p.replace(/<br\s*\/?>/g, " ")}</Fragment>;
        if (p.startsWith("**"))
          return (
            <strong key={i}>
              <MdInline text={p.slice(2, -2)} doc={doc} />
            </strong>
          );
        if (p.startsWith("`"))
          return (
            <code key={i} className="rounded bg-muted px-1 py-0.5 text-[0.85em] text-foreground">
              {p.slice(1, -1)}
            </code>
          );
        if (p.startsWith("_")) return <em key={i}>{p.slice(1, -1)}</em>;
        const m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(p)!;
        return (
          <a key={i} href={resolveLink(m[2], doc)} className="underline underline-offset-2 hover:text-foreground">
            <MdInline text={m[1]} doc={doc} />
          </a>
        );
      })}
    </>
  );
}

export function MdTable({
  head,
  rows,
  doc,
  caption,
}: {
  head: string[];
  rows: string[][];
  doc: string;
  caption?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="bg-muted/50">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-3 py-2 align-bottom font-medium">
                <MdInline text={h} doc={doc} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t align-top">
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2">
                  <MdInline text={c} doc={doc} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
