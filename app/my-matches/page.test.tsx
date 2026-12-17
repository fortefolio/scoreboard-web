import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import MyMatchesPage from "./page";

const insertMock = vi.fn();
const mockUser = { id: "user-1" };
const mockSearchParams = new URLSearchParams();
const mockRouter = { push: vi.fn() };
const mockSupabase = {
  from: (table: string) => {
    if (table === "matches") {
      return {
        select: () => ({
          eq: () => ({
            order: () => Promise.resolve({ data: [], error: null }),
          }),
        }),
        insert: (payload: any) => {
          insertMock(payload);
          return {
            select: () => Promise.resolve({ data: [{ id: "m-1" }], error: null }),
          };
        },
      };
    }
    return {
      select: () => ({
        eq: () => ({
          order: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    };
  },
  channel: () => ({
    on: function () {
      return this;
    },
    subscribe: () => ({}),
  }),
  removeChannel: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => mockSearchParams,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    supabase: mockSupabase,
  }),
}));

vi.mock("@/components/FollowButton", () => ({
  FollowButton: () => <button type="button" aria-label="Follow" />,
  SportFavoriteButton: () => <button type="button" aria-label="Sport Favorite" />,
}));

describe("MyMatchesPage", () => {
  beforeEach(() => {
    insertMock.mockClear();
  });

  it("auto-assigns creator as accepted umpire when creating a match", async () => {
    render(
      <LanguageProvider>
        <MyMatchesPage />
      </LanguageProvider>
    );

    const newMatchBtn = await screen.findByRole("button", { name: /New Match/i });
    fireEvent.click(newMatchBtn);

    const team1Input = await screen.findByPlaceholderText("Team Alpha");
    const team2Input = await screen.findByPlaceholderText("Team Beta");

    fireEvent.change(team1Input, { target: { value: "Team Alpha" } });
    fireEvent.change(team2Input, { target: { value: "Team Beta" } });

    const createBtns = screen.getAllByRole("button", { name: /Create Match/i });
    fireEvent.click(createBtns[createBtns.length - 1]);

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledTimes(1);
    });

    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organizer_id: "user-1",
        umpire_id: "user-1",
        umpire_invite_status: "accepted",
      })
    );
  });
});
