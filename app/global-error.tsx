"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0b0d14] text-[#eef0f5] flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-xl font-bold mb-2">Something went wrong</h2>
        <p className="text-sm text-slate-400 mb-6">
          An unexpected error occurred. Our team has been notified.
        </p>
        <button
          onClick={() => reset()}
          className="px-4 py-2 rounded-lg bg-white text-slate-950 text-sm font-medium cursor-pointer"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
