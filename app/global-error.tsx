"use client";

/** EC-R07: an error in the root layout itself; plain HTML, no app styles. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 560, margin: "80px auto", padding: "0 24px" }}>
        <h1>Something went wrong</h1>
        <p>The site failed to load. Please try again in a moment.</p>
        {error.digest && <p>Error ID: {error.digest}</p>}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the root layout failed: reload the page fully */}
        <a href="/">Go to the home page</a>
      </body>
    </html>
  );
}
