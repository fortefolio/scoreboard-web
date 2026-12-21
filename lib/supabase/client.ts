"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";
import { createFetchWithTimeout } from "./fetchWithTimeout";

let browserClient: ReturnType<typeof createBrowserClient> | undefined;
const timedFetch = createFetchWithTimeout();

// In-tab promise queue to avoid cross-tab navigator.locks deadlocks in @supabase/auth-js
// when a background tab or stalled refresh_token holds the Web Lock.
const inTabLocks = new Map<string, Promise<unknown>>();
async function inTabLock<R>(name: string, _acquireTimeout: number, fn: () => Promise<R>): Promise<R> {
  const prev = inTabLocks.get(name) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  inTabLocks.set(name, next);
  try {
    return await next;
  } finally {
    if (inTabLocks.get(name) === next) {
      inTabLocks.delete(name);
    }
  }
}

export function getSupabaseBrowserClient() {
  if (browserClient) return browserClient;
  const { url, anonKey } = supabaseEnv();
  browserClient = createBrowserClient(url, anonKey, {
    global: {
      fetch: timedFetch,
    },
    auth: {
      lock: inTabLock,
    },
  });
  return browserClient;
}
