import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-background text-text-primary">
      <div className="max-w-md w-full rounded-2xl border border-outline-variant bg-surface-container p-6 text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-text-muted">
          404
        </p>
        <h1 className="text-xl font-bold tracking-tight">Page not found</h1>
        <p className="text-sm text-text-secondary">
          The match, tournament, or page you&apos;re looking for doesn&apos;t exist or was removed.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-block px-4 py-2 rounded-lg bg-text-primary text-surface-container-lowest text-xs font-semibold hover:bg-white transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
