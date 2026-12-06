import { describe, expect, it } from "vitest";
import {
  agentBlock,
  assistantPrompt,
  markdownUrl,
  mcpConnect,
  openInLinks,
  PATTERN_LABEL,
  shareDescription,
  shareTitle,
} from "@/lib/share";
import { p1Guide, p3Guide } from "../fixtures/guides";

const base = "https://oauth-path-guides.vercel.app";

describe("share channels (A29)", () => {
  it("Open-in links carry the .md URL in the prompt (AC)", () => {
    const md = markdownUrl(base, "gmail", "01M93W36MRZWFBNBSA1DXHZSYC");
    expect(md).toBe(`${base}/guides/gmail.md?v=01M93W36MRZWFBNBSA1DXHZSYC`);
    const links = openInLinks(md);
    expect(links.map((l) => l.name)).toEqual(["Claude", "ChatGPT", "Perplexity"]);
    for (const l of links) {
      const q = new URL(l.href).searchParams.get("q");
      expect(q).toBe(assistantPrompt(md));
      expect(q).toContain(md);
    }
  });

  it("link-preview title is product + pattern; description is the public-stage verdict", () => {
    const g = p3Guide();
    expect(shareTitle(g)).toBe(`${g.resolved.product}: ${PATTERN_LABEL.P3} (P3)`);
    const pub = g.sections.verdict.byStage.find((v) => v.stage === "public")!;
    expect(shareDescription(g)).toContain(pub.difficultyReason.slice(0, 40));
    expect(shareDescription(g).startsWith("Public app:")).toBe(true);
  });

  it("MCP snippets point at /api/mcp", () => {
    const c = mcpConnect(base);
    expect(c.claudeCode).toBe(`claude mcp add --transport http oauth-path ${base}/api/mcp`);
    expect(JSON.parse(c.config)).toEqual({ mcpServers: { "oauth-path": { type: "http", url: `${base}/api/mcp` } } });
  });

  it("the coding-agent block lists values with tags, steps in order, and stop points", () => {
    for (const g of [p1Guide(), p3Guide()]) {
      const block = agentBlock(g, `${base}/guides/${g.slug}`, markdownUrl(base, g.slug));
      const lines = block.split("\n");
      expect(block).toContain(markdownUrl(base, g.slug));
      if (g.sections.composio.callbackUri)
        expect(block).toMatch(/Callback \(redirect\) URI: .+ \[(T|T-probe|S|R|I|\?)\]/);
      for (const t of g.sections.scopes.tiers) expect(block).toContain(`\`${t.scope}\``);
      g.sections.steps.forEach((s, i) => {
        const line = lines.find((l) => l.startsWith(`${i + 1}. ${s.title}`));
        expect(line).toBeDefined();
        expect(line).toContain(s.owner === "agent" ? "you can do this" : "STOP:");
      });
      expect(block).toMatch(/Never sign in, accept terms, pay, submit for provider review/);
    }
  });
});
