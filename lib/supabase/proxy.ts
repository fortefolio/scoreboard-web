import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";
import { createFetchWithTimeout } from "./fetchWithTimeout";
import { isProtectedPath } from "@/lib/auth/protected-routes";
import { buildCspHeader, buildCspReportOnlyHeader } from "@/lib/security/csp";

const SECURITY_HEADERS: Record<string, string> = {
  ...(process.env.NODE_ENV !== "development"
    ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload" }
    : {}),
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

function applySecurityHeaders(res: NextResponse): NextResponse {
  Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
    if (!res.headers.has(key)) {
      res.headers.set(key, value);
    }
  });
  res.headers.set("Content-Security-Policy", buildCspHeader());
  if (process.env.NODE_ENV === "production") {
    res.headers.set("Content-Security-Policy-Report-Only", buildCspReportOnlyHeader());
  }
  return res;
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const { url, anonKey } = supabaseEnv();
  const supabase = createServerClient(url, anonKey, {
    global: {
      fetch: createFetchWithTimeout(4000),
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        Object.entries(headers ?? {}).forEach(([key, value]) => {
          response.headers.set(key, value);
        });
      },
    },
  });

  const pathname = request.nextUrl.pathname;
  const hasSupabaseAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));

  // Immediately redirect unauthenticated visitors on protected routes without an Auth round-trip.
  if (!hasSupabaseAuthCookie && isProtectedPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/";
    redirectUrl.searchParams.set("auth", "login");
    redirectUrl.searchParams.set("next", pathname);
    const redirectResponse = NextResponse.redirect(redirectUrl);
    redirectResponse.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
    return applySecurityHeaders(redirectResponse);
  }

  // Skip the server-side auth round-trip for unauthenticated guests on public landing/match/pricing routes.
  if (!hasSupabaseAuthCookie && (pathname === "/" || pathname === "/pricing" || pathname.startsWith("/match/"))) {
    if (!response.headers.has("Cache-Control")) {
      response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
    }
    if (!response.headers.has("Vary")) {
      response.headers.set("Vary", "Cookie");
    }
    return applySecurityHeaders(response);
  }

  let user = null;
  let authFailed = false;
  try {
    const res = await supabase.auth.getUser();
    user = res.data.user;
  } catch {
    authFailed = true;
  }

  if (!user && !authFailed && isProtectedPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/";
    redirectUrl.searchParams.set("auth", "login");
    redirectUrl.searchParams.set("next", pathname);
    const redirectResponse = NextResponse.redirect(redirectUrl);
    redirectResponse.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
    return applySecurityHeaders(redirectResponse);
  }

  // Enforce private caching on cookie-authenticated requests to prevent edge KV / CDN cross-tenant caching
  if (!response.headers.has("Cache-Control")) {
    response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
  }
  if (!response.headers.has("Vary")) {
    response.headers.set("Vary", "Cookie");
  }

  return applySecurityHeaders(response);
}
