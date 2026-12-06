import { anthropicClient, type ModelClient } from "@/lib/agent/anthropic";

/** The model client the copilot routes use; a module of its own so tests can replace it. */
export const copilotModel = (): ModelClient => anthropicClient();
