import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ReportModal from "./ReportModal";

const mockInvoke = vi.fn();
let mockUser: { id: string } | null = { id: "user-1" };

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: mockUser,
    supabase: {
      functions: {
        invoke: mockInvoke,
      },
    },
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import { toast } from "sonner";

describe("ReportModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: "user-1" };
    mockInvoke.mockResolvedValue({ data: { reported: true }, error: null });
  });

  it("submits report via report-content Edge Function and closes modal", async () => {
    const onClose = vi.fn();
    render(
      <ReportModal
        isOpen={true}
        onClose={onClose}
        entityType="match"
        entityId="123e4567-e89b-12d3-a456-426614174000"
        entityLabel="Team A vs Team B"
      />
    );

    fireEvent.click(screen.getByRole("radio", { name: "Spam or fake event" }));
    fireEvent.change(screen.getByPlaceholderText("Add optional context"), {
      target: { value: "Fake test spam" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("report-content", {
        body: {
          entityType: "match",
          entityId: "123e4567-e89b-12d3-a456-426614174000",
          reason: "spam",
          details: "Fake test spam",
        },
      });
      expect(toast.success).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("prompts guests to sign in instead of calling Edge Function", () => {
    mockUser = null;
    render(
      <ReportModal
        isOpen={true}
        onClose={vi.fn()}
        entityType="tournament"
        entityId="123e4567-e89b-12d3-a456-426614174000"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Please sign in to submit a report.");
  });
});
