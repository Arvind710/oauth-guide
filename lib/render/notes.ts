import type { Guide } from "@/lib/schema/guide";

/**
 * Forwardable plain-text notes (A20, A34). Written for non-developers, so
 * evidence tags are left out; the guide link carries the evidence.
 */
export function renderAdminNote(guide: Guide, guideUrl?: string): string {
  const { note, when } = guide.sections.adminKit;
  return [
    note.trim(),
    when.length ? `\nWhen this applies:\n${when.map((c) => `- ${c.text}`).join("\n")}` : "",
    guideUrl ? `\nDetails: ${guideUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .trim();
}

export function renderBriefingNote(guide: Guide, guideUrl?: string): string {
  const { briefingNote, byStage } = guide.sections.usersSee;
  const testing = byStage.find((u) => u.stage === "testing")?.claims ?? [];
  return [
    briefingNote.trim(),
    testing.length ? `\nWhat you'll see while we test:\n${testing.map((c) => `- ${c.text}`).join("\n")}` : "",
    guideUrl ? `\nMore: ${guideUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .trim();
}
