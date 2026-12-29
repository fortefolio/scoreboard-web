function getSupabaseConnectOrigins(rawUrl?: string): string[] {
  const origins = ["https://*.supabase.co", "wss://*.supabase.co"];
  if (!rawUrl) return origins;
  try {
    const parsed = new URL(rawUrl);
    origins.push(parsed.origin);
    const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    origins.push(`${wsProtocol}//${parsed.host}`);
  } catch {
    // Ignore malformed env URL
  }
  return Array.from(new Set(origins));
}

export function buildCspHeader(): string {
  const isDev = process.env.NODE_ENV !== "production";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const isLocalDb =
    Boolean(supabaseUrl?.includes("localhost")) ||
    Boolean(supabaseUrl?.includes("127.0.0.1"));

  const baseConnectOrigins = [
    "'self'",
    ...getSupabaseConnectOrigins(supabaseUrl),
    "https://api.stripe.com",
    "https://challenges.cloudflare.com",
    "https://cloudflareinsights.com",
    "https://static.cloudflareinsights.com",
    "https://*.ingest.sentry.io",
    "https://*.ingest.us.sentry.io",
    "https://*.ingest.de.sentry.io",
  ];

  const connectSrc =
    isDev || isLocalDb
      ? `connect-src ${baseConnectOrigins.join(" ")} http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*;`
      : `connect-src ${baseConnectOrigins.join(" ")};`;

  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com https://challenges.cloudflare.com;"
    : "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://challenges.cloudflare.com;";

  return [
    "default-src 'self';",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;",
    "font-src 'self' data: https://fonts.gstatic.com;",
    "img-src 'self' data: blob: https:;",
    "frame-src 'self' https://challenges.cloudflare.com;",
    connectSrc,
    "frame-ancestors 'none';",
    "object-src 'none';",
    "base-uri 'none';",
  ].join(" ");
}

/**
 * Stricter Report-Only CSP (no `'unsafe-inline'` in `script-src`, narrower `img-src`)
 * to collect compatibility signals before enforcing with `cacheComponents: true`.
 */
export function buildCspReportOnlyHeader(): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseHttpOrigins = getSupabaseConnectOrigins(supabaseUrl).filter((o) =>
    o.startsWith("http")
  );
  const imgSrc = `img-src 'self' data: blob: ${supabaseHttpOrigins.join(" ")} https://lh3.googleusercontent.com;`;

  const baseConnectOrigins = [
    "'self'",
    ...getSupabaseConnectOrigins(supabaseUrl),
    "https://api.stripe.com",
    "https://challenges.cloudflare.com",
    "https://cloudflareinsights.com",
    "https://static.cloudflareinsights.com",
    "https://*.ingest.sentry.io",
    "https://*.ingest.us.sentry.io",
    "https://*.ingest.de.sentry.io",
  ];

  return [
    "default-src 'self';",
    "script-src 'self' https://static.cloudflareinsights.com https://challenges.cloudflare.com;",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;",
    "font-src 'self' data: https://fonts.gstatic.com;",
    imgSrc,
    "frame-src 'self' https://challenges.cloudflare.com;",
    `connect-src ${baseConnectOrigins.join(" ")};`,
    "frame-ancestors 'none';",
    "object-src 'none';",
    "base-uri 'none';",
  ].join(" ");
}
