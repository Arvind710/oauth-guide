# Security

Please report a vulnerability privately through GitHub's **Report a vulnerability** button on the repository's Security tab, not in a public issue. Include the URL or endpoint, the steps, and what an attacker gains.

What's in place: security headers and a Content-Security-Policy on every response (`lib/security-headers.ts`); per-IP rate limits and a daily cap on paid endpoints (`lib/ratelimit.ts`); a spend ledger that refuses new runs at the budget; fetched pages and pasted text treated as data, never instructions; and a full-history secrets scan (gitleaks) in CI. The site stores no accounts, OAuth tokens or client secrets.

Known trade-off: scripts are allowed inline (`'unsafe-inline'`), because a per-request nonce would make every guide page dynamic and drop the prebuilt, cached pages.
