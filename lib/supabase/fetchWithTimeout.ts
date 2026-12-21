const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

/**
 * Wraps `fetch` with an AbortController timeout so stalled Supabase Auth/REST
 * requests fail fast instead of hanging indefinitely in `(pending)`.
 */
export function createFetchWithTimeout(timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const controller = new AbortController();
    const upstreamSignal = init?.signal;

    const onUpstreamAbort = () => controller.abort(upstreamSignal?.reason);
    if (upstreamSignal) {
      if (upstreamSignal.aborted) {
        controller.abort(upstreamSignal.reason);
      } else {
        upstreamSignal.addEventListener("abort", onUpstreamAbort, { once: true });
      }
    }

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } catch (err) {
      if (timedOut) {
        const timeoutErr = new Error("Request timed out. Please check your connection and try again.");
        timeoutErr.name = "TimeoutError";
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (upstreamSignal) {
        upstreamSignal.removeEventListener("abort", onUpstreamAbort);
      }
    }
  };
}
