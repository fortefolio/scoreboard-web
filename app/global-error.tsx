"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex items-center justify-center px-4 bg-[#07080d] text-white antialiased">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#10121a] p-6 text-center space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/50">
            ScoreBoard
          </p>
          <h1 className="text-xl font-bold tracking-tight">Unexpected Error</h1>
          <p className="text-sm text-white/70">
            {error?.message || "A critical error occurred. Please reload the page."}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={reset}
              className="px-4 py-2 rounded-lg bg-white text-[#07080d] text-xs font-semibold hover:bg-white/90 transition-colors cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
