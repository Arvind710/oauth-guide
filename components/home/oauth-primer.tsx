import { directory, snapshotDate } from "@/lib/composio/snapshot";

/** In-app OAuth primer (A25): the three parties, and managed vs your own app. */
export function OAuthPrimer() {
  const total = directory.managedCount + directory.byoCount;
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      <ol className="grid gap-3 sm:grid-cols-3">
        {[
          [
            "You",
            "register an OAuth app with the provider (Google, Microsoft, GitHub…) and get a client ID and secret.",
          ],
          [
            "The provider",
            "decides who may use that app: just you and testers, your organisation, or anyone, and whether review applies.",
          ],
          [
            "Your users",
            "click Connect, see the provider's consent screen and grant your agent access to their account.",
          ],
        ].map(([who, what], i) => (
          <li key={who} className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Step {i + 1}</p>
            <p>
              <strong>{who}</strong> {what}
            </p>
          </li>
        ))}
      </ol>
      <p>
        On Composio, <strong>{directory.managedCount}</strong> of {total} OAuth toolkits have a Composio-managed app you
        can use straight away. The other <strong>{directory.byoCount}</strong> need your own app, and that app&apos;s
        path to approval is what these guides map.{" "}
        <a href={directory.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          Source
        </a>{" "}
        <span className="text-muted-foreground">(as of {snapshotDate})</span>.
      </p>
    </div>
  );
}
