import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { buildCspHeader, buildCspReportOnlyHeader } from "./lib/security/csp";

const nextConfig: NextConfig = {
  /* * React Compiler (Stable in 16.2)
   * Automatically optimizes components. No more manual useMemo/useCallback!
   */
  reactCompiler: true,

  /* * Cache Components (Replaces experimental.ppr and experimental.dynamicIO)
   * Enables the "use cache" directive for high-performance edge caching.
   */
  cacheComponents: true,

  /* * Ensure all link-preview scrapers, SEO tools, and Lighthouse receive
   * resolved <title>/<meta> tags in <head> instead of streamed metadata.
   */
  htmlLimitedBots: /.*/,

  /* * Allow 127.0.0.1 and localhost as dev origins so Playwright and local browser
   * can load HMR / RSC chunks without being blocked. No effect in prod.
   */
  allowedDevOrigins: ["127.0.0.1", "localhost"],

  images: {
    /* * Cloudflare Pages does not support the default Node.js image resizer.
     * Setting this to 'unoptimized' allows the Cloudflare CDN to handle assets.
     */
    unoptimized: true,
  },

  ...(process.env.NODE_ENV !== "production"
    ? {
        logging: {
          fetches: {
            fullUrl: true,
          },
          /* * New in 16.2: Forwards browser console errors directly to your
           * Beelink terminal during development.
           */
          browserToTerminal: true,
        },
      }
    : {}),

  experimental: {
    /* * Provides IntelliSense for your .env variables (Supabase URL/Key)
     * so you get autocomplete and type-checking in your code.
     */
    typedEnv: true,
  },

  async headers() {
    const isDev = process.env.NODE_ENV !== "production";
    const cspDirectives = buildCspHeader();

    return [
      {
        source: "/.well-known/apple-app-site-association",
        headers: [
          {
            key: "Content-Type",
            value: "application/json",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          ...(isDev
            ? []
            : [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains; preload",
                },
              ]),
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          {
            key: "Content-Security-Policy",
            value: cspDirectives,
          },
          ...(isDev
            ? []
            : [
                {
                  key: "Content-Security-Policy-Report-Only",
                  value: buildCspReportOnlyHeader(),
                },
              ]),
        ],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  silent: true,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
});