"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";
import { createFetchWithTimeout } from "./fetchWithTimeout";

let browserClient: ReturnType<typeof createBrowserClient> | undefined;
const timedFetch = createFetchWithTimeout();

export function getSupabaseBrowserClient() {
  if (browserClient) return browserClient;
  const { url, anonKey } = supabaseEnv();
  browserClient = createBrowserClient(url, anonKey, {
    global: {
      fetch: timedFetch,
    },
  });
  return browserClient;
}
