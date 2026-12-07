/**
 * Security headers for every response (EC-R08). Scripts load only from this
 * site; 'unsafe-inline' stays because Next.js streams its data in inline
 * scripts and a nonce would make every page dynamic (no prebuilt or cached
 * guides, A41). Previews also allow Vercel's toolbar.
 */
export function securityHeaders(
  env: string | undefined = process.env.VERCEL_ENV,
  dev = process.env.NODE_ENV === "development",
) {
  const preview = env === "preview";
  // React's development build evaluates code for its debugging tools; production never does.
  const devEval = dev ? " 'unsafe-eval'" : "";
  const live = preview ? " https://vercel.live" : "";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${devEval}${live}`,
    `style-src 'self' 'unsafe-inline'${live}`,
    "img-src 'self' data: blob: https:",
    `font-src 'self'${live}`,
    `connect-src 'self'${live}${preview ? " wss://ws-us3.pusher.com" : ""}`,
    `frame-src ${preview ? "https://vercel.live" : "'none'"}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ];
}
