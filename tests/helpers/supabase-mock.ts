import { vi } from "vitest";
import type { Session, User } from "@supabase/supabase-js";

type Listener = (event: string, session: Session | null) => void;

export function createSupabaseMock(initial: { user?: User | null } = {}) {
  const listeners: Listener[] = [];
  let currentSession: Session | null = initial.user
    ? ({ user: initial.user, access_token: "test", refresh_token: "test" } as unknown as Session)
    : null;

  const emit = (event: string, session: Session | null) => {
    currentSession = session;
    listeners.forEach((l) => l(event, session));
  };

  // Per-table response queue. Each entry is the value the next chained query
  // against that table will resolve with. FIFO; falls back to { data: [], error: null }.
  const responses = new Map<string, { data: any; error: any }[]>();

  const queryBuilder = (table: string) => {
    const builder: any = {
      select: vi.fn(() => builder),
      insert: vi.fn(() => builder),
      update: vi.fn(() => builder),
      delete: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      neq: vi.fn(() => builder),
      gt: vi.fn(() => builder),
      gte: vi.fn(() => builder),
      lt: vi.fn(() => builder),
      lte: vi.fn(() => builder),
      or: vi.fn(() => builder),
      is: vi.fn(() => builder),
      in: vi.fn(() => builder),
      ilike: vi.fn(() => builder),
      order: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      maybeSingle: vi.fn(() => Promise.resolve().then(() => nextResponse(table))),
      single: vi.fn(() => Promise.resolve().then(() => nextResponse(table))),
      then: (resolve: (value: { data: any; error: any }) => void) =>
        Promise.resolve().then(() => resolve(nextResponse(table))),
    };
    return builder;
  };

  const nextResponse = (table: string) => {
    const queue = responses.get(table);
    if (queue && queue.length > 0) return queue.shift()!;
    return { data: [], error: null };
  };

  const channel = {
    on: vi.fn(() => channel),
    subscribe: vi.fn(() => channel),
  };

  return {
    auth: {
      getUser: vi.fn(() => Promise.resolve({ data: { user: currentSession?.user ?? null }, error: null })),
      getSession: vi.fn(() => Promise.resolve({ data: { session: currentSession }, error: null })),
      signInWithPassword: vi.fn((credentials: { email: string; password: string }) => {
        const user = { id: "test-user", email: credentials.email } as unknown as User;
        emit("SIGNED_IN", { user, access_token: "t", refresh_token: "r" } as unknown as Session);
        return Promise.resolve({ data: { user, session: currentSession }, error: null });
      }),
      signUp: vi.fn(() => Promise.resolve({ data: { user: null, session: null }, error: null })),
      signOut: vi.fn(() => {
        emit("SIGNED_OUT", null);
        return Promise.resolve({ error: null });
      }),
      onAuthStateChange: vi.fn((cb: Listener) => {
        listeners.push(cb);
        return {
          data: {
            subscription: {
              unsubscribe: vi.fn(() => {
                const idx = listeners.indexOf(cb);
                if (idx >= 0) listeners.splice(idx, 1);
              }),
            },
          },
        };
      }),
    },
    from: vi.fn((table: string) => queryBuilder(table)),
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(),
    __emit: emit,
    /** Queue the next response for a given table (FIFO). */
    __queueResponse: (table: string, response: { data: any; error: any }) => {
      const queue = responses.get(table) ?? [];
      queue.push(response);
      responses.set(table, queue);
    },
    /** Clear all queued responses (call in beforeEach). */
    __resetResponses: () => responses.clear(),
  };
}

export type SupabaseMock = ReturnType<typeof createSupabaseMock>;
