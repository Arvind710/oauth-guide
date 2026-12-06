/**
 * The stop rule appended to every agent task. Kept identical to STOP in
 * scripts/lab/lib.mjs (the library builders); a test checks they match.
 */
export const STOP =
  "Stop and ask me before you accept any terms or policy, click Allow or Authorize on a consent screen, publish the app, submit anything for review, or enable billing. Never show, copy or store the client secret.";
export const withStop = (body: string) => `${body}\n\n${STOP}`;
