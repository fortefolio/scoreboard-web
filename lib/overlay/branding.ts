export interface OverlayBrandingOptions {
  accentColor: string | null;
  sponsorText: string | null;
  logoUrl: string | null;
  showBrand: boolean;
}

export interface BuildOverlayUrlOptions {
  position: "top" | "bottom";
  scale: "sm" | "md" | "lg";
  accentColor?: string;
  sponsorText?: string;
  logoUrl?: string;
  showBrand?: boolean;
}

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function sanitizeHexColor(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : null;
}

export function sanitizeSponsorText(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : null;
}

export function sanitizeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function parseOverlayBranding(params: {
  get: (key: string) => string | null;
}): OverlayBrandingOptions {
  return {
    accentColor: sanitizeHexColor(params.get("accent")),
    sponsorText: sanitizeSponsorText(params.get("sponsor")),
    logoUrl: sanitizeHttpsUrl(params.get("logo")),
    showBrand: params.get("brand") !== "0",
  };
}

export function buildOverlayUrl(
  origin: string,
  matchId: string,
  options: BuildOverlayUrlOptions
): string {
  const query = new URLSearchParams();
  query.set("pos", options.position);
  query.set("scale", options.scale);

  if (options.showBrand === false) {
    query.set("brand", "0");
  }

  const safeAccent = sanitizeHexColor(options.accentColor);
  if (safeAccent) query.set("accent", safeAccent);

  const safeSponsor = sanitizeSponsorText(options.sponsorText);
  if (safeSponsor) query.set("sponsor", safeSponsor);

  const safeLogo = sanitizeHttpsUrl(options.logoUrl);
  if (safeLogo) query.set("logo", safeLogo);

  return `${origin}/match/${matchId}/overlay?${query.toString()}`;
}
