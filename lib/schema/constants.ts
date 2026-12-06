/**
 * Plain constants shared by the schemas and by client components. Kept free of
 * zod so importing one doesn't ship the schema library to the browser.
 */

/** Journey states in path order (product.md §4). Order matters for Do this next. */
export const JOURNEY_STATES = [
  "S0", "S1", "S1a", "S1b", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9", "S10", "S11", "S12",
] as const; // prettier-ignore

/** Who does a timeline step. "done-for-you" means the guide generates it. */
export const LAB_OWNERS = ["done-for-you", "your-agent", "you-only", "provider", "customer-admin"] as const;
