import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import StreamOverlayModal from "./StreamOverlayModal";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("StreamOverlayModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates browser source URL with custom accent, sponsor, logo, and brand toggle", () => {
    render(<StreamOverlayModal isOpen={true} onClose={vi.fn()} matchId="match-abc" />);

    fireEvent.click(screen.getByRole("button", { name: "Bottom" }));
    fireEvent.click(screen.getByRole("button", { name: "LG" }));
    fireEvent.change(screen.getByPlaceholderText("Club / Sponsor Name"), {
      target: { value: "Club Padel" },
    });
    fireEvent.change(screen.getByPlaceholderText("Logo URL (https://...)"), {
      target: { value: "https://skorbrd.com/logo.png" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Accent #10b981" }));
    fireEvent.click(screen.getByLabelText("ScoreBoard Badge"));

    const input = screen.getByDisplayValue(/\/match\/match-abc\/overlay\?/) as HTMLInputElement;
    const url = new URL(input.value, "https://skorbrd.com");
    expect(url.searchParams.get("pos")).toBe("bottom");
    expect(url.searchParams.get("scale")).toBe("lg");
    expect(url.searchParams.get("brand")).toBe("0");
    expect(url.searchParams.get("accent")).toBe("#10b981");
    expect(url.searchParams.get("sponsor")).toBe("Club Padel");
    expect(url.searchParams.get("logo")).toBe("https://skorbrd.com/logo.png");
  });
});
