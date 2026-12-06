import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "@/components/site/site-header";

describe("site header", () => {
  it("is the logo and the theme switch: no Guides link, no agent menu, no How it was built (moved to docs/product-decisions.md)", () => {
    const html = renderToStaticMarkup(<SiteHeader />);
    expect(html).not.toContain(">Guides<");
    expect(html).not.toContain("Use with your agent");
    expect(html).not.toContain("How it was built");
    expect(html).not.toContain("Error lookup");
  });
});
