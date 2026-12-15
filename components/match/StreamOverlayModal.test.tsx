import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import StreamOverlayModal from "./StreamOverlayModal";
import { toast } from "sonner";

const mockUpload = vi.fn();
const mockGetPublicUrl = vi.fn();
const mockGetUser = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/lib/supabase/client", () => ({
  getSupabaseBrowserClient: () => ({
    auth: {
      getUser: mockGetUser,
    },
    storage: {
      from: () => ({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      }),
    },
  }),
}));

describe("StreamOverlayModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-123" } } });
    mockUpload.mockResolvedValue({ error: null });
    mockGetPublicUrl.mockReturnValue({
      data: { publicUrl: "https://proj.supabase.co/storage/v1/object/public/overlay-assets/user-123/logo.png" },
    });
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

  it("rejects SVG and unsupported image formats without uploading", async () => {
    const { container } = render(
      <StreamOverlayModal isOpen={true} onClose={vi.fn()} matchId="match-abc" />
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const svgFile = new File(["<svg></svg>"], "evil.svg", { type: "image/svg+xml" });
    fireEvent.change(fileInput, { target: { files: [svgFile] } });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Please use PNG, WebP, or JPEG.");
    });
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("rejects files over 512 KB when not compressed below the limit", async () => {
    const { container } = render(
      <StreamOverlayModal isOpen={true} onClose={vi.fn()} matchId="match-abc" />
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const bigBytes = new Uint8Array(600 * 1024);
    const bigFile = new File([bigBytes], "huge.png", { type: "image/png" });
    // Ensure createImageBitmap is absent so prepareLogoBlob passes the raw file through
    const origBitmap = (globalThis as any).createImageBitmap;
    (globalThis as any).createImageBitmap = undefined;
    try {
      fireEvent.change(fileInput, { target: { files: [bigFile] } });
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith("Image too large (max 512 KB).");
      });
      expect(mockUpload).not.toHaveBeenCalled();
    } finally {
      (globalThis as any).createImageBitmap = origBitmap;
    }
  });

  it("uploads a valid PNG to overlay-assets and updates the overlay logo URL", async () => {
    const { container } = render(
      <StreamOverlayModal isOpen={true} onClose={vi.fn()} matchId="match-abc" />
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const validPng = new File([new Uint8Array([137, 80, 78, 71])], "club.png", {
      type: "image/png",
    });

    const origBitmap = (globalThis as any).createImageBitmap;
    (globalThis as any).createImageBitmap = undefined;
    try {
      fireEvent.change(fileInput, { target: { files: [validPng] } });

      await waitFor(() => {
        expect(mockUpload).toHaveBeenCalledTimes(1);
      });

      const uploadedPath = mockUpload.mock.calls[0][0] as string;
      expect(uploadedPath).toMatch(/^user-123\/\d+\.png$/);
      expect(toast.success).toHaveBeenCalledWith("Logo uploaded!");

      const input = screen.getByDisplayValue(/\/match\/match-abc\/overlay\?/) as HTMLInputElement;
      const url = new URL(input.value, "https://skorbrd.com");
      expect(url.searchParams.get("logo")).toBe(
        "https://proj.supabase.co/storage/v1/object/public/overlay-assets/user-123/logo.png"
      );
    } finally {
      (globalThis as any).createImageBitmap = origBitmap;
    }
  });
});
