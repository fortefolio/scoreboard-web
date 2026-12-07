import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import UserProfilePage from "./page";

let mockAuthUser: { id: string } | null = { id: "viewer-1" };

const targetUser = {
  id: "target-user-1",
  username: "gjoforte",
  subscription_tier: "pro",
  created_at: "2026-05-01T00:00:00Z",
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const mockSupabase = {
  from: (table: string) => {
    if (table === "users") {
      return {
        select: () => ({
          ilike: () => ({
            maybeSingle: vi.fn().mockResolvedValue({ data: targetUser, error: null }),
          }),
        }),
      };
    }
    return {
      select: () => ({
        or: () => ({
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
        eq: () => ({
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      }),
    };
  },
};

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: mockAuthUser,
    supabase: mockSupabase,
  }),
}));

vi.mock("@/components/FollowButton", () => ({
  FollowButton: ({ entityId, entityType }: { entityId: string; entityType: string }) => (
    <button type="button" data-testid="user-follow-btn">
      Follow {entityType}:{entityId}
    </button>
  ),
  SportFavoriteButton: () => null,
}));

describe("UserProfilePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = { id: "viewer-1" };
  });

  it("renders user handle, Pro badge, metadata, and Follow button for another user", async () => {
    const params = Object.assign(Promise.resolve({ username: "gjoforte" }), {
      status: "fulfilled",
      value: { username: "gjoforte" },
    });
    await act(async () => {
      render(<UserProfilePage params={params} />);
    });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "@gjoforte" })).toBeInTheDocument();
    });

    expect(screen.getByText("Pro")).toBeInTheDocument();
    expect(screen.getByText(/Member since/i)).toBeInTheDocument();
    expect(screen.getByTestId("user-follow-btn")).toHaveTextContent("Follow user:target-user-1");
  });

  it("hides Follow button when viewing own profile", async () => {
    mockAuthUser = { id: "target-user-1" };
    const params = Object.assign(Promise.resolve({ username: "gjoforte" }), {
      status: "fulfilled",
      value: { username: "gjoforte" },
    });
    await act(async () => {
      render(<UserProfilePage params={params} />);
    });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "@gjoforte" })).toBeInTheDocument();
    });

    expect(screen.queryByTestId("user-follow-btn")).not.toBeInTheDocument();
  });
});
