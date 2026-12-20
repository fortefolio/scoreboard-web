/**
 * Sanitizes an OAuth redirect `next` path to prevent open-redirect attacks.
 */
export function sanitizeNextPath(nextParam: string | null, origin: string): string {
  if (!nextParam) return "/";
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }
  try {
    const parsed = new URL(trimmed, origin);
    if (parsed.origin !== origin) return "/";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}
