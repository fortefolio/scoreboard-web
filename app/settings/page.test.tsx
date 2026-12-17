import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SettingsPage from "./page";

// Mock router
const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

// Mock Sonner toast
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

// Mock Supabase & Auth
const mockUser = {
  id: "user-123-uuid",
  email: "testuser@scoreboard.app",
};

const mockSignOut = vi.fn();
const mockSupabase = {
  from: vi.fn(),
  rpc: vi.fn(),
  functions: {
    invoke: vi.fn(),
  },
  auth: {
    updateUser: vi.fn(),
  },
};

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: mockUser,
    supabase: mockSupabase,
    signOut: mockSignOut,
  }),
}));

describe("SettingsPage Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "users") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  username: "johndoe",
                  display_name: "John Doe",
                  subscription_tier: "free",
                  preferences: {
                    language: "en",
                    default_sport: "tennis",
                    sound_enabled: true,
                  },
                },
                error: null,
              }),
            }),
            ilike: vi.fn().mockReturnValue({
              neq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: null, // No conflicting username
                  error: null,
                }),
              }),
            }),
          }),
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
          }),
        };
      }
      return {
        select: vi.fn(),
        update: vi.fn(),
      };
    });

    mockSupabase.rpc.mockImplementation((fn: string) => {
      if (fn === "export_user_data") {
        return Promise.resolve({
          data: {
            profile: { id: "user-123-uuid", username: "johndoe" },
            tournaments: [],
            matches: [],
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    mockSupabase.functions.invoke.mockImplementation((fn: string) => {
      if (fn === "delete-account") {
        return Promise.resolve({ data: { deleted: true }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });
  });

  it("renders profile settings by default with loaded user information", async () => {
    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("testuser@scoreboard.app")).toBeInTheDocument();
      expect(screen.getByDisplayValue("johndoe")).toBeInTheDocument();
      expect(screen.getByDisplayValue("John Doe")).toBeInTheDocument();
      expect(screen.getByText(/FREE PLAN/i)).toBeInTheDocument();
    });
  });

  it("switches to Preferences tab and allows updating options", async () => {
    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByText("Preferences")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Preferences"));

    await waitFor(() => {
      expect(screen.getByText("Display Language")).toBeInTheDocument();
      expect(screen.getByText("Default Sport Filter")).toBeInTheDocument();
      expect(screen.getByText("Save Preferences")).toBeInTheDocument();
    });
  });

  it("switches to Notifications tab and renders toggle switches for global and sport-specific alerts", async () => {
    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("settings-tab-notifications")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("settings-tab-notifications"));

    await waitFor(() => {
      expect(screen.getByTestId("web-notification-settings")).toBeInTheDocument();
    });

    const allNotifSwitch = screen.getByTestId("web-notif-switch-all");
    const umpireSwitch = screen.getByTestId("web-notif-switch-umpire");

    expect(allNotifSwitch).toHaveAttribute("aria-checked", "true");
    expect(umpireSwitch).toHaveAttribute("role", "switch");
    expect(umpireSwitch).toHaveAttribute("aria-checked", "true");

    // All 10 sport accordions render collapsed and disabled by default
    expect(screen.getByTestId("web-notif-accordion-badminton")).toBeInTheDocument();
    expect(screen.getByTestId("web-notif-accordion-futsal")).toBeInTheDocument();
    expect(screen.getByTestId("web-notif-accordion-tennis")).toBeInTheDocument();

    // Expand Tennis accordion and disable it independently
    fireEvent.click(screen.getByTestId("web-notif-accordion-tennis"));
    const tennisEnabledSwitch = await screen.findByTestId("web-notif-switch-tennis-enabled");
    const tennisSetsSwitch = screen.getByTestId("web-notif-switch-tennis-sets");
    const tennisGamesSwitch = screen.getByTestId("web-notif-switch-tennis-games");

    expect(tennisEnabledSwitch).toHaveAttribute("aria-checked", "true");
    expect(tennisSetsSwitch).toHaveAttribute("aria-checked", "true");
    expect(tennisGamesSwitch).toHaveAttribute("aria-checked", "false");

    fireEvent.click(tennisEnabledSwitch);
    expect(tennisEnabledSwitch).toHaveAttribute("aria-checked", "false");

    // Expand Badminton and verify it remains independently enabled
    fireEvent.click(screen.getByTestId("web-notif-accordion-badminton"));
    const badmintonEnabledSwitch = await screen.findByTestId("web-notif-switch-badminton-enabled");
    expect(badmintonEnabledSwitch).toHaveAttribute("aria-checked", "true");

    fireEvent.click(umpireSwitch);
    expect(umpireSwitch).toHaveAttribute("aria-checked", "false");
    fireEvent.click(allNotifSwitch);
    expect(allNotifSwitch).toHaveAttribute("aria-checked", "false");
  });

  it("switches to Security tab and allows GDPR data export trigger", async () => {
    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByText("Security & Credentials")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Security & Credentials"));

    await waitFor(() => {
      expect(screen.getByText(/GDPR Data Portability/i)).toBeInTheDocument();
      expect(screen.getByText("Download My Data (JSON)")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Download My Data (JSON)"));

    await waitFor(() => {
      expect(mockSupabase.rpc).toHaveBeenCalledWith("export_user_data");
    });
  });

  it("switches to Danger Zone and protects account deletion behind DELETE confirmation", async () => {
    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByText("Danger Zone")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Danger Zone"));

    await waitFor(() => {
      expect(screen.getByText(/Delete Account \(GDPR Article 17\)/i)).toBeInTheDocument();
    });

    const deleteButton = screen.getByRole("button", { name: /Permanently Delete Account/i });
    expect(deleteButton).toBeDisabled();

    const confirmInput = screen.getByPlaceholderText("DELETE");
    fireEvent.change(confirmInput, { target: { value: "DELETE" } });

    expect(deleteButton).not.toBeDisabled();

    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(mockSupabase.functions.invoke).toHaveBeenCalledWith("delete-account");
      expect(mockSignOut).toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledWith("/");
    });
  });

  it("keeps the Settings tab bar sticky at the top on scroll", async () => {
    render(<SettingsPage />);

    const tabsBar = await screen.findByTestId("settings-tabs-bar");
    expect(tabsBar.className).toContain("sticky");
  });

  it("shows Manage billing and Cancels on date for canceling Stripe PRO subscriptions", async () => {
    mockSupabase.rpc.mockImplementation((fn: string) => {
      if (fn === "get_my_subscription") {
        return Promise.resolve({
          data: {
            tier: "pro",
            provider: "stripe",
            cancel_at_period_end: true,
            current_period_end: "2027-01-15T00:00:00Z",
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    render(<SettingsPage />);

    expect(await screen.findByText("Pro Plan")).toBeInTheDocument();
    expect(screen.getByText(/Cancels on /i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Manage billing/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Redeem voucher/i })).not.toBeInTheDocument();
  });

  it("shows store hint without Redeem voucher for mobile IAP PRO subscriptions", async () => {
    mockSupabase.rpc.mockImplementation((fn: string) => {
      if (fn === "get_my_subscription") {
        return Promise.resolve({
          data: {
            tier: "pro",
            provider: "apple",
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    render(<SettingsPage />);

    expect(await screen.findByText("Subscribed via App Store / Google Play")).toBeInTheDocument();
    expect(screen.getByText("Manage in store")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Redeem voucher/i })).not.toBeInTheDocument();
  });
});
