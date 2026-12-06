import { ImageResponse } from "next/og";
import { DEFAULT_CHOICE, keyFigures, tierOf } from "@/lib/lab/path";
import { DEFAULT_INPUTS } from "@/lib/lab/templates";
import { collectClaims } from "@/lib/rules/claims";
import { DIFFICULTY_LABEL } from "@/lib/render/labels";
import type { Difficulty, Guide } from "@/lib/schema/guide";
import type { LabGuide } from "@/lib/schema/guide-v2";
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

const SHORT_STAGE: Record<string, string> = {
  testing: "Testing",
  private: "Private",
  public: "Public",
  after_approval: "After approval",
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
  // Centred, so services that crop the middle of the image (Notion's bookmark
  // thumbnail) still show the product and the verdicts.
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        padding: "48px 64px",
        background: "#ffffff",
        color: "#0a0a0a",
        fontFamily: "sans-serif",
        textAlign: "center",
      }}
    >
      <div style={{ display: "flex", fontSize: 24, color: "#525252" }}>
        oauth-path · {g.meta.reviewedBy === "human" ? "Reviewed guide" : "Live guide"}
      </div>
      <div style={{ display: "flex", marginTop: 14, fontSize: 76, fontWeight: 700, lineHeight: 1.05 }}>
        {g.resolved.product}
      </div>
      <div style={{ display: "flex", marginTop: 10, fontSize: 32, color: "#404040" }}>
        {PATTERN_LABEL[g.pattern]} ({g.pattern})
      </div>
      <div style={{ display: "flex", marginTop: 40, gap: 28 }}>
        {stages.map((v) => (
          <div key={v.stage} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", fontSize: 24, color: "#525252" }}>{SHORT_STAGE[v.stage]}</div>
            <div
              style={{
                display: "flex",
                padding: "8px 20px",
                borderRadius: 999,
                background: PILL[v.difficulty].bg,
                color: PILL[v.difficulty].fg,
                fontSize: 28,
                fontWeight: 600,
              }}
            >
              {DIFFICULTY_LABEL[v.difficulty]}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", marginTop: 44, fontSize: 22, color: "#737373" }}>
        {evidenceLine(g)} · generated {g.meta.generatedAt.slice(0, 10)}
      </div>
    </div>,
    OG_SIZE,
  );
}

/** Open Graph image for a timeline guide: the headline and the three key figures for the default answers. */
export function timelineOgImage(g: LabGuide): ImageResponse {
  const figures = keyFigures(g, { ...DEFAULT_CHOICE, tier: tierOf(g, DEFAULT_INPUTS.scopes) });
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        padding: "48px 64px",
        background: "#ffffff",
        color: "#0a0a0a",
        fontFamily: "sans-serif",
        textAlign: "center",
      }}
    >
      <div style={{ display: "flex", fontSize: 24, color: "#525252" }}>
        oauth-path · {g.product} · tested in {g.provider}&apos;s console {g.lastReviewed}
      </div>
      <div style={{ display: "flex", marginTop: 18, fontSize: 60, fontWeight: 700, lineHeight: 1.1, maxWidth: 1000 }}>
        {g.headline ?? `${g.product} OAuth app guide`}
      </div>
      <div style={{ display: "flex", marginTop: 44, gap: 24 }}>
        {figures.map((f) => (
          <div
            key={f.note}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              width: 320,
              padding: "16px 12px",
              border: "2px solid #e5e5e5",
              borderRadius: 16,
            }}
          >
            <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>{f.value}</div>
            <div style={{ display: "flex", marginTop: 6, fontSize: 20, color: "#525252" }}>{f.note}</div>
          </div>
        ))}
      </div>
    </div>,
    OG_SIZE,
  );
}
