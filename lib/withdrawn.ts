/**
 * Generated guides taken off the site while they are rewritten: not listed, not served (page, .md,
 * versions, MCP), and a search for the app says so instead of opening or regenerating it.
 * Amplitude (2026-12-07): a "not OAuth" guide that missed Amplitude's MCP OAuth and cited only a
 * third-party page.
 */
export const WITHDRAWN = new Set<string>(["amplitude"]);
export const isWithdrawn = (slug: string) => WITHDRAWN.has(slug.split("~")[0]);
export const WITHDRAWN_MESSAGE = "This app's guide is being rewritten. Check back soon.";
