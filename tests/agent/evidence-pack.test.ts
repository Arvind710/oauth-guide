import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clampQuote, tagFor } from "@/lib/agent/draft";
import { libraryInputs, parseEvidencePack, packNotes, REPO_BLOB } from "@/lib/agent/evidence-pack";
import type { EvidenceNote } from "@/lib/agent/types";

const note = (kind: EvidenceNote["kind"]): EvidenceNote => ({
  id: "n",
  kind,
  topic: "registration",
  fact: "f",
  url: "https://example.test",
  title: "t",
  quote: "q",
});

describe("evidence packs (A6)", () => {
  it("parses header fields and the findings table", () => {
    const pack = parseEvidencePack(
      "x",
      [
        "Product: X",
        "Log: docs/evidence/hands-on/x.md",
        "Tested: 2026-12-05",
        "| ID | Topic | Fact | On-screen text |",
        "|---|---|---|---|",
        '| GH1 | tokens | Fact one. | "Shown text" |',
      ].join("\n"),
    );
    expect(pack).toMatchObject({ product: "X", tested: "2026-12-05", rows: [{ id: "GH1", screen: "Shown text" }] });
    expect(packNotes(pack)[0]).toMatchObject({
      kind: "hands_on",
      url: `${REPO_BLOB}/docs/evidence/hands-on/x.md#gh1`,
      quote: 'Observed first-hand: Fact one. On screen: "Shown text"',
    });
  });

  it("rejects a pack without Product or Tested", () => {
    expect(() => parseEvidencePack("x", "| GH1 | a | b | c |")).toThrow(/Product and Tested/);
  });

  it("loads Gmail with the Google provider path", async () => {
    const lib = await libraryInputs("gmail");
    expect(lib?.providerPathRef).toBe("google@2026-12-05");
    const ids = lib!.notes.map((n) => n.id);
    expect(ids).toContain("h-gc4");
    expect(ids).toContain("pp-google.gc9");
    expect(lib!.notes.every((n) => n.kind === "hands_on")).toBe(true);
  });

  it("returns null for an app with no pack (Shopify)", async () => {
    expect(await libraryInputs("shopify")).toBeNull();
  });

  it("every pack and provider note points at an anchor that exists in its log", async () => {
    for (const slug of ["gmail", "github", "notion", "outlook"]) {
      const lib = await libraryInputs(slug);
      for (const n of lib!.notes) {
        const [file, anchor] = n.url.replace(`${REPO_BLOB}/`, "").split("#");
        const full = path.join(process.cwd(), file);
        expect(existsSync(full), n.url).toBe(true);
        expect(readFileSync(full, "utf8"), n.url).toContain(`<a id="${anchor}"></a>`);
      }
    }
  });
});

describe("tagFor", () => {
  it("tags a claim citing a hands-on note T", () => {
    expect(tagFor("S", [note("hands_on"), note("official")])).toBe("T");
  });
  it("keeps official over probe and reported", () => {
    expect(tagFor("S", [note("official"), note("probe")])).toBe("S");
    expect(tagFor("S", [note("reported")])).toBe("R");
  });
});

describe("clampQuote", () => {
  it("keeps short quotes and cuts long ones at a word, within 300 characters", () => {
    expect(clampQuote("short")).toBe("short");
    const long = "word ".repeat(100);
    const c = clampQuote(long);
    expect(c.length).toBeLessThanOrEqual(300);
    expect(c.endsWith("…")).toBe(true);
  });
});
