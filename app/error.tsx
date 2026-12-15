"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[RouteError]", error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-background text-text-primary">
      <div className="max-w-md w-full rounded-2xl border border-outline-variant bg-surface-container p-6 text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-text-muted">
          ScoreBoard
        </p>
        <h1 className="text-xl font-bold tracking-tight">Something went wrong</h1>
        <p className="text-sm text-text-secondary">
          An unexpected error occurred while loading this page.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={reset}
            className="px-4 py-2 rounded-lg bg-text-primary text-surface-container-lowest text-xs font-semibold hover:bg-white transition-colors cursor-pointer"
          >
            Try again
          </button>
          <Link
            href="/"
            className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
