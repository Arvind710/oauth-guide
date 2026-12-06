import { describe, expect, it } from "vitest";
import { handsOnFindings, paragraph, pngSize, readDoc, resolveLink, section, tables } from "@/lib/built/markdown";

describe("'How this was built' reads the docs it renders", () => {
  it("finds every table the page shows", () => {
    const product = readDoc("product.md");
    expect(tables(section(product, "Decision log"))[0].head).toEqual(["Step", "Decision"]);
    expect(tables(section(product, "9. Hypotheses"))[0].rows).toHaveLength(9);
    expect(tables(section(product, "10. Hands-on tests"))[1].rows).toHaveLength(9);
    const verification = readDoc("verification.md");
    expect(tables(section(verification, "Sample"))[0].rows).toHaveLength(50);
    expect(paragraph(section(verification, "Totals"), "Reading VS-4.")).toMatch(/five errors/);
    const heldout = readDoc("eval-results/2026-12-06-heldout.md");
    for (const h of ["Judged results", "Automatic gates", "Gate miss"])
      expect(tables(section(heldout, h))[0].rows.length).toBeGreaterThan(0);
  });

  it("reads all 21 hands-on findings with their screenshots", () => {
    const f = handsOnFindings();
    expect(f).toHaveLength(21);
    expect(f.every((x) => x.image)).toBe(true);
    expect(pngSize(f[0].image!).width).toBeGreaterThan(100);
  });

  it("keeps escaped pipes inside cells and resolves doc links to the repository", () => {
    expect(tables("| a | b |\n|---|---|\n| x \\| y | z |")[0].rows[0]).toEqual(["x | y", "z"]);
    expect(resolveLink("../eval.md#3-verification-sample", "eval-results/x.md")).toBe(
      "https://github.com/Arvind710/oauth-path/blob/main/docs/eval.md#3-verification-sample",
    );
  });
});
