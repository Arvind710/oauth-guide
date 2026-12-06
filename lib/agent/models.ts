/**
 * Model choice per stage (A3) and list prices for cost estimates (USD per
 * million tokens; web search per request). Prices: Claude API list prices at
 * the time of writing; the web search price is an assumption to verify
 * against the Console's usage page.
 */
export const MODELS = {
  sonnet: "claude-sonnet-5-5",
  opus: "claude-opus-5-5",
} as const;

export type ModelId = (typeof MODELS)[keyof typeof MODELS];
export type Effort = "low" | "medium" | "high";

export const STAGE_MODEL = {
  resolve: { model: MODELS.sonnet, effort: "low", maxTokens: 4_000 },
  research: { model: MODELS.sonnet, effort: "medium", maxTokens: 16_000 },
  draft: { model: MODELS.sonnet, effort: "medium", maxTokens: 16_000 },
  // Effort lowered from "high" to "medium" after M3 measurements (maintainer decision, 2026-12-05).
  selfcheck: { model: MODELS.opus, effort: "medium", maxTokens: 16_000 },
  repair: { model: MODELS.sonnet, effort: "low", maxTokens: 16_000 },
  copilot: { model: MODELS.sonnet, effort: "low", maxTokens: 4_000 },
  compose: { model: MODELS.sonnet, effort: "low", maxTokens: 12_000 },
} as const satisfies Record<string, { model: ModelId; effort: Effort; maxTokens: number }>;

export type StageName = keyof typeof STAGE_MODEL;

/**
 * The model for a stage, with an optional override for evaluation runs
 * (eval.yml): MODEL_<STAGE>=claude-… (e.g. MODEL_SELFCHECK). Only models with
 * a known price are accepted, so the ledger stays exact; anything else throws.
 */
export function stageConfig(stage: StageName, env: Record<string, string | undefined> = process.env) {
  const cfg = STAGE_MODEL[stage];
  const override = env[`MODEL_${stage.toUpperCase()}`]?.trim();
  if (!override) return cfg;
  if (!(Object.values(MODELS) as string[]).includes(override))
    throw new Error(`MODEL_${stage.toUpperCase()}="${override}" is not one of ${Object.values(MODELS).join(", ")}.`);
  return { ...cfg, model: override as ModelId };
}

export const PRICES: Record<ModelId, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
};
export const WEB_SEARCH_USD = 0.01;

export interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  webSearches: number;
}

export const emptyUsage = (): Usage => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, webSearches: 0 });

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    input: a.input + b.input,
    output: a.output + b.output,
    cacheRead: a.cacheRead + b.cacheRead,
    cacheWrite: a.cacheWrite + b.cacheWrite,
    webSearches: a.webSearches + b.webSearches,
  };
}

export function costUsd(model: ModelId, u: Usage): number {
  const p = PRICES[model];
  return (
    (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000 +
    u.webSearches * WEB_SEARCH_USD
  );
}

/** Planning estimate for one full guide (architecture §5.4), used by the budget guard. */
export const ESTIMATED_RUN_USD = 0.6;
