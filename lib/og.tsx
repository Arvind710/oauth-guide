import { ImageResponse } from "next/og";
import { collectClaims } from "@/lib/rules/claims";
import { DIFFICULTY_LABEL, STAGE_LABEL } from "@/lib/render/labels";
import type { Difficulty, Guide } from "@/lib/schema/guide";
import { PATTERN_LABEL } from "@/lib/share";

/** Open Graph image for a guide (A29, architecture §9): product, pattern, the verdict by stage. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = "oauth-path guide: the verdict by stage for an approved OAuth app";

const PILL: Record<Difficulty, { bg: string; fg: string }> = {
  easy: { bg: "#dcfce7", fg: "#166534" },
  moderate: { bg: "#e0f2fe", fg: "#075985" },
  hard: { bg: "#fef3c7", fg: "#92400e" },
  very_hard: { bg: "#ffedd5", fg: "#9a3412" },
  blocked: { bg: "#fee2e2", fg: "#991b1b" },
};

/** Share of claims backed by a first-hand test or an official or reported source. */
function evidenceLine(g: Guide): string {
  const claims = collectClaims(g).map((c) => c.claim);
  const confident = claims.filter((c) => ["T", "T-probe", "S", "R"].includes(c.tag)).length;
  return `${claims.length} evidence-tagged claims · ${claims.length ? Math.round((confident / claims.length) * 100) : 0}% sourced or tested`;
}

export function guideOgImage(g: Guide | null): ImageResponse {
  if (!g)
    return new ImageResponse(
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 56,
          background: "#fff",
        }}
      >
        oauth-path
      </div>,
      OG_SIZE,
    );
  const stages = g.sections.verdict.byStage.slice(0, 3);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: "56px 64px",
        background: "#ffffff",
        color: "#0a0a0a",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 26, color: "#525252" }}>
        oauth-path · {g.resolved.provider} · {g.meta.reviewedBy === "human" ? "Reviewed library guide" : "Live guide"}
      </div>
      <div style={{ display: "flex", marginTop: 18, fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>
        {g.resolved.product}
      </div>
      <div style={{ display: "flex", marginTop: 10, fontSize: 34, color: "#404040" }}>
        {PATTERN_LABEL[g.pattern]} ({g.pattern})
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 40, gap: 16 }}>
        {stages.map((v) => (
          <div key={v.stage} style={{ display: "flex", alignItems: "center", fontSize: 30 }}>
            <div style={{ display: "flex", width: 660 }}>{STAGE_LABEL[v.stage]}</div>
            <div
              style={{
                display: "flex",
                padding: "6px 18px",
                borderRadius: 999,
                background: PILL[v.difficulty].bg,
                color: PILL[v.difficulty].fg,
                fontWeight: 600,
              }}
            >
              {DIFFICULTY_LABEL[v.difficulty]}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", marginTop: "auto", fontSize: 24, color: "#525252" }}>
        {evidenceLine(g)} · generated {g.meta.generatedAt.slice(0, 10)}
      </div>
    </div>,
    OG_SIZE,
  );
}
