import { describe, expect, it } from "vitest";
import { parseDirectory } from "@/lib/composio/directory";
import snapshot from "@/data/composio-managed.json";

const md = (managed: string[], byo: string[], m = managed.length, b = byo.length) =>
  [
    "# Managed OAuth apps",
    `## Composio-managed OAuth available (${m})`,
    "| Toolkit | Slug |",
    "|---|---|",
    ...managed.map((s) => `| [${s.toUpperCase()}](/toolkits/${s}.md) | \`${s.toUpperCase()}\` |`),
    `## Bring your own OAuth app (${b})`,
    "| Toolkit | Slug |",
    "|---|---|",
    ...byo.map((s) => `| [${s}](/toolkits/${s}.md) | \`${s.toUpperCase()}\` |`),
    "## See also",
    "| [Other](/toolkits/other.md) | `OTHER` |",
  ].join("\n");

describe("parseDirectory (A11)", () => {
  it("reads both tables and ignores rows under other headings", () => {
    const d = parseDirectory(md(["gmail", "notion"], ["shopify"]));
    expect(d).toMatchObject({ managedCount: 2, byoCount: 1 });
    expect(d.toolkits).toEqual({
      gmail: { name: "GMAIL", managed: true },
      notion: { name: "NOTION", managed: true },
      shopify: { name: "shopify", managed: false },
    });
  });

  it("fails loudly when row counts disagree with the headings", () => {
    expect(() => parseDirectory(md(["gmail"], ["shopify"], 2, 1))).toThrow(/do not match/);
  });

  it("fails loudly when the headings are missing", () => {
    expect(() => parseDirectory("# Something else")).toThrow(/layout changed/);
  });

  it("the committed snapshot is complete and consistent", () => {
    const t = Object.values(snapshot.toolkits);
    expect(t).toHaveLength(snapshot.directory.managedCount + snapshot.directory.byoCount);
    expect(t.filter((x) => x.managed)).toHaveLength(snapshot.directory.managedCount);
  });
});
