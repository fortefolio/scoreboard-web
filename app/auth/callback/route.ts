import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "@/lib/supabase/env";
import { sanitizeNextPath } from "./sanitize";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const safeNext = sanitizeNextPath(searchParams.get("next"), origin);

  if (!code) {
    return NextResponse.redirect(new URL("/?auth=login", origin));
  }

  const response = NextResponse.redirect(new URL(safeNext, origin), {
    headers: {
      "Cache-Control": "private, no-store",
    },
  });

  const { url, anonKey } = supabaseEnv();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/?auth=login", origin));
  }

  return response;
}
