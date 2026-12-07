/**
 * Who does a step, as the tested guides decide it: shared by the converter (read-time rules) and the
 * run view's "guide taking shape" cards, so both show the same owner. No imports: safe in the browser.
 */

/**
 * Signing in, approving a consent screen or testing with your own account is yours: an agent
 * never clicks Allow on your behalf (as in every tested guide), whatever the draft said.
 */
export const YOURS_ONLY =
  /\b(sign(ing)? in|log(ging)? in|consent|authori[sz]e|approve|allow)\b|\byour own (account|user)\b|\btest\b.*\b(account|sign-in|flow)\b/i;

/**
 * Console form work a browser agent in the developer's signed-in console can do (the tested
 * guides' rule): create or register the app or client, add a redirect URL, set app settings, fill
 * in details or a listing form, enable an API, add test users. Drafts often call these "yours"
 * when the sources lack the form's labels; read-time rules move them to "your agent".
 */
export const CONSOLE_FORM =
  /\b(create|register|set up|add|configure|fill( in| out)?|enable|turn on|activate|update|edit)\b.*\b(app|application|client|integration|connection|redirect|callback|urls?|uris?|settings|details|form|listing|branding|consent screen|test users?|apis?|distribution|webhooks?|event subscriptions?|bot|features?)\b/i;

/** What stays yours however it is worded: terms, secrets, money, identity, review, signing in. */
export const NOT_AGENT =
  /\b(terms|agree|accept|secret|credentials?|password|keys?|tokens?|pay|payment|billing|price|verify|verification|domain|polic(y|ies)|privacy|submit\w*|review|wait|sign(ing)? (in|up)|log(ging)? in|install\w*|consent|approve|allow|authori[sz]e|legal|contract|identity|tax|bank|test(ing)? (with|on)|own (account|workspace|user)|accounts?|fund\w*|credits?|purchase|buy|subscri\w*|plans?|profiles?|marketplace|app store|organi[sz]ations?|partner|register for|workspaces?|directory listing)\b/i;

/** A step that decides which scopes to request (not one that adds them in a console). */
export const PICK_SCOPES = /\b(choose|pick|select|decide( on)?)\b.*\b(scopes?|permissions?|capabilities)\b/i;

/** The owner a draft step shows once the read-time rules apply (draft owner names). */
export function draftOwner(title: string, owner: string): string {
  if (PICK_SCOPES.test(title)) return "page";
  if (owner === "developer" && CONSOLE_FORM.test(title) && !NOT_AGENT.test(title)) return "agent";
  if (owner === "agent" && YOURS_ONLY.test(title)) return "developer";
  return owner;
}
