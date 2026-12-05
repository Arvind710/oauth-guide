import { z } from "zod";
import { Claim, Sections } from "./guide";

/**
 * Provider-wide facts shared by a provider's product guides (A14), e.g. Google
 * brand verification. Product guides reference a version via `providerPathRef`.
 */
export const ProviderPath = z.object({
  provider: z.string().regex(/^[a-z0-9-]+$/),
  version: z.iso.date(),
  /** Product assumed when a query names only the provider (EC-A13). */
  defaultProduct: z.string().optional(),
  claims: z.array(Claim),
  sections: Sections.partial(),
});

export type ProviderPath = z.infer<typeof ProviderPath>;

export const providerPathRef = (p: Pick<ProviderPath, "provider" | "version">) => `${p.provider}@${p.version}`;
