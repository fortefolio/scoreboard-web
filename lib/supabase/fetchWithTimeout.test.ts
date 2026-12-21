import { describe, it, expect, vi, afterEach } from "vitest";
import { createFetchWithTimeout } from "./fetchWithTimeout";

describe("createFetchWithTimeout (web)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("aborts stalled requests after timeoutMs with TimeoutError", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      })
    );

    const timedFetch = createFetchWithTimeout(500);
    const promise = timedFetch("https://example.supabase.co/auth/v1/token");
    const assertion = expect(promise).rejects.toMatchObject({
      name: "TimeoutError",
      message: expect.stringContaining("timed out"),
    });

    await vi.advanceTimersByTimeAsync(500);
    await assertion;
  });

  it("returns response normally when fetch resolves before timeout", async () => {
    const okRes = new Response("ok", { status: 200 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okRes));

    const timedFetch = createFetchWithTimeout(5000);
    const res = await timedFetch("https://example.supabase.co/rest/v1/matches");
    expect(res.status).toBe(200);
  });
});
