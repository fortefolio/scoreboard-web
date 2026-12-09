import { describe, it, expect } from "vitest";
import {
  buildOverlayUrl,
  parseOverlayBranding,
  sanitizeHexColor,
  sanitizeHttpsUrl,
  sanitizeSponsorText,
} from "./branding";

describe("overlay branding helpers", () => {
  it("validates hex colors and rejects invalid CSS values", () => {
    expect(sanitizeHexColor("#10b981")).toBe("#10b981");
    expect(sanitizeHexColor("#fff")).toBe("#fff");
    expect(sanitizeHexColor("red; background:url(x)")).toBeNull();
    expect(sanitizeHexColor("#12345")).toBeNull();
  });

  it("sanitizes sponsor text to max 40 chars", () => {
    expect(sanitizeSponsorText("  Club Padel  ")).toBe("Club Padel");
    expect(sanitizeSponsorText("A".repeat(60))).toHaveLength(40);
    expect(sanitizeSponsorText("   ")).toBeNull();
  });

  it("allows only https logo URLs", () => {
    expect(sanitizeHttpsUrl("https://skorbrd.com/logo.png")).toBe("https://skorbrd.com/logo.png");
    expect(sanitizeHttpsUrl("http://skorbrd.com/logo.png")).toBeNull();
    expect(sanitizeHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeHttpsUrl("data:image/svg+xml,<svg/>")).toBeNull();
  });

  it("builds and parses overlay URLs consistently", () => {
    const url = buildOverlayUrl("https://skorbrd.com", "match-1", {
      position: "bottom",
      scale: "lg",
      accentColor: "#f59e0b",
      sponsorText: "Lisboa Open",
      logoUrl: "https://skorbrd.com/club.png",
      showBrand: false,
    });

    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/match/match-1/overlay");
    expect(parsed.searchParams.get("pos")).toBe("bottom");
    expect(parsed.searchParams.get("scale")).toBe("lg");

    const branding = parseOverlayBranding(parsed.searchParams);
    expect(branding).toEqual({
      accentColor: "#f59e0b",
      sponsorText: "Lisboa Open",
      logoUrl: "https://skorbrd.com/club.png",
      showBrand: false,
    });
  });
});
