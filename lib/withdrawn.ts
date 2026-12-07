/**
 * Generated guide versions taken off the site after mistakes were found: every version of the app
 * generated before the date is not listed, not served (page, .md, version links, MCP) and not
 * reused for a search, so the next search writes a new guide with the fixed agent. Until then the
 * app's page says the guide is being rewritten.
 * Amplitude (2026-12-07): a "not OAuth" guide that missed Amplitude's MCP OAuth, cited a connector
 * vendor's page as official and was shown in the earlier format (EC-B03).
 */
export const WITHDRAWN: Record<string, string> = { amplitude: "2026-12-07T18:35:00Z" };

const base = (slug: string) => slug.split("~")[0];
/** The app has withdrawn versions (its page explains when no newer guide exists). */
export const hasWithdrawn = (slug: string) => base(slug) in WITHDRAWN;
/** This version was generated before its app's withdrawal date. */
export const isWithdrawnVersion = (slug: string, generatedAt: string) =>
  hasWithdrawn(slug) && generatedAt < WITHDRAWN[base(slug)];
