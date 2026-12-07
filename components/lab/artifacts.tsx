"use client";

import { Download } from "lucide-react";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Answers } from "@/lib/lab/path";
import { codeArtifacts, textArtifact, type Artifact, type Filled } from "@/lib/lab/templates";
import type { LabGuide } from "@/lib/schema/guide-v2";

/** Generated work for one step: code in tabs, every other artifact as a copyable block. */
export function Artifacts({
  keys,
  guide,
  filled,
  answers,
}: {
  keys: string[];
  guide: LabGuide;
  filled: Filled;
  answers: Answers;
}) {
  if (keys.length === 0) return null;
  return (
    <div className="space-y-3">
      {keys.map((k) =>
        k === "code" ? (
          <Code key={k} guide={guide} filled={filled} />
        ) : (
          <Draft key={k} a={textArtifact(k, guide, filled, answers)} />
        ),
      )}
    </div>
  );
}

function Draft({ a }: { a: Artifact | undefined }) {
  return a ? <Block a={a} /> : null;
}

function Code({ guide, filled }: { guide: LabGuide; filled: Filled }) {
  const all = codeArtifacts(guide, filled);
  return (
    <div className="rounded-lg border">
      <p className="border-b px-3 py-2 text-sm font-medium">Generated: OAuth code for your inputs</p>
      <Tabs defaultValue={all[0].key} className="p-3">
        <TabsList>
          {all.map((a) => (
            <TabsTrigger key={a.key} value={a.key}>
              {a.title}
            </TabsTrigger>
          ))}
        </TabsList>
        {all.map((a) => (
          <TabsContent key={a.key} value={a.key}>
            <Body a={a} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

export function Block({ a }: { a: Artifact }) {
  return (
    <div className="rounded-lg border">
      <p className="border-b px-3 py-2 text-sm font-medium">Generated: {a.title}</p>
      <div className="p-3">
        <Body a={a} />
      </div>
    </div>
  );
}

function Body({ a }: { a: Artifact }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([a.body], { type: "text/plain" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: a.filename ?? "file.txt" });
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <p className="mb-2 text-xs text-muted-foreground">{a.use}</p>
      <pre
        className={`max-h-96 overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed ${
          a.lang === "text" || a.lang === "markdown" ? "whitespace-pre-wrap" : "whitespace-pre"
        }`}
      >
        <code>{a.body}</code>
      </pre>
      <div className="mt-2 flex gap-2">
        <CopyButton label="Copy" text={a.body} />
        {a.filename && (
          <Button type="button" size="sm" variant="outline" onClick={download}>
            <Download aria-hidden="true" />
            Download {a.filename}
          </Button>
        )}
      </div>
    </>
  );
}
