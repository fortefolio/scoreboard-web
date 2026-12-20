import { describe, it, expect } from "vitest";
import { sanitizeNextPath } from "./sanitize";

describe("sanitizeNextPath", () => {
  const origin = "https://skorbrd.com";

  it("allows valid relative paths with query strings", () => {
    expect(sanitizeNextPath("/my-tournaments?tab=all", origin)).toBe("/my-tournaments?tab=all");
    expect(sanitizeNextPath("/match/123", origin)).toBe("/match/123");
  });

  it("rejects open redirect attempts and falls back to /", () => {
    expect(sanitizeNextPath("//evil.com", origin)).toBe("/");
    expect(sanitizeNextPath("https://evil.com/phish", origin)).toBe("/");
    expect(sanitizeNextPath("/\\evil.com", origin)).toBe("/");
    expect(sanitizeNextPath(null, origin)).toBe("/");
  });
});
