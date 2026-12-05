import type { Difficulty, Owner, Stage, Tag } from "@/lib/schema/guide";

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Easy",
  moderate: "Moderate",
  hard: "Hard",
  very_hard: "Very hard",
  blocked: "Blocked for your account type",
};

export const STAGE_LABEL: Record<Stage, string> = {
  testing: "Testing (you and listed testers)",
  private: "Private (your own organisation or store)",
  public: "Public (any user)",
  after_approval: "After approval",
};

export const OWNER_LABEL: Record<Owner, string> = {
  agent: "your coding agent",
  developer: "you",
  provider: "the provider",
  customer_admin: "your customer's admin",
};

export const TAG_LABEL: Record<Tag, string> = {
  T: "tested hands-on",
  "T-probe": "observed by an automated check",
  S: "official source",
  R: "reported source",
  I: "inferred",
  "?": "unverified or conflicting",
};

export const PARTIAL_BANNER =
  "This guide is incomplete: generation stopped before every section was researched. Missing parts are listed under Evidence.";
