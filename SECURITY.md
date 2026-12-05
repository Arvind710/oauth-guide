# Security

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's **Report a vulnerability** button on this repository's Security tab. Do not open a public issue. Expect an acknowledgement within a few days.

## How this project handles secrets and data

- **Secrets** (`ANTHROPIC_API_KEY`, Redis tokens) exist only in deployment environment variables, local `.env.local` files (gitignored) and, for the manual evaluation workflow, a GitHub Actions secret. They are never sent to the browser. A secret scan (gitleaks) runs on every push.
- **No accounts, no personal data.** Rate limiting stores a salted hash of the client IP, never the IP itself. Copilot chat and journey progress stay in the browser.
- **Web content is untrusted.** Fetched pages and probe responses are treated as data, never as instructions; model output is schema-constrained.
- **Probes are credential-free.** The agent never signs in to a provider, registers an app or submits anything. Probe requests are HTTPS-only to public addresses, with redirect, timeout and size limits.

Design details: [`docs/architecture.md` §12](docs/architecture.md#12-security-and-privacy).
