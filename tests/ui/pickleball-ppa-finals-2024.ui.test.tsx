import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import VolleyballScoreboard from "@/app/match/[matchId]/scoreboard/VolleyballScoreboard";

const insertMock = vi.fn().mockResolvedValue({ error: null });
const updateMock = vi.fn().mockReturnValue({
  eq: vi.fn().mockResolvedValue({ error: null }),
});

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: (table: string) => ({
      insert: (payload: any) => insertMock(table, payload),
      update: (payload: any) => updateMock(payload),
    }),
  },
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

/**
 * 2024 CIBC PPA Tour Finals — Men's Singles Final
 * Hunter Johnson vs Connor Garnett
 * Official Game Scores: 11-6, 12-10 (2-0)
 */
const mockPickleballMatch = {
  id: "ppa-finals-2024-mens-singles",
  sport_type: "Pickleball",
  court: "Championship Court — San Clemente",
  participants: [
    { name: "Hunter Johnson" },
    { name: "Connor Garnett" },
  ],
  scores: {
    serving_index: null,
    current: { home: 0, away: 0 },
    volleyball: {
      sets: [],
      current_set: 1,
      timeouts: { home: 2, away: 2 },
    },
  },
  tournaments: { name: "CIBC PPA Tour Finals 2024" },
};

describe("Pickleball UI Interaction Tests — 2024 PPA Tour Finals (Hunter Johnson vs Connor Garnett)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles initial server selection and click-by-click point scoring & timeout", async () => {
    const user = userEvent.setup();
    render(<VolleyballScoreboard matchData={mockPickleballMatch} canEdit={true} />);

    const johnsonTossBtn = screen.getByRole("button", { name: "Hunter Johnson" });
    await user.click(johnsonTossBtn);

    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "ppa-finals-2024-mens-singles",
          event_data: { type: "start_scoreboard", initial_server_index: 0 },
        }),
      ])
    );

    const pointButtons = screen.getAllByRole("button", { name: /^POINT$/i });
    await user.click(pointButtons[0]);

    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          event_data: { type: "point_won", side: "home" },
        }),
      ])
    );

    const timeoutBtns = screen.getAllByRole("button", { name: /Tempo|Timeout/i });
    await user.click(timeoutBtns[0]);
    expect(updateMock).toHaveBeenCalled();
  });

  it("renders completed 11-6, 12-10 game history (win-by-2 deuce game)", () => {
    const completedMatch = {
      ...mockPickleballMatch,
      scores: {
        serving_index: 0,
        current: { home: 0, away: 0 },
        volleyball: {
          sets: [
            { home: 11, away: 6 },
            { home: 12, away: 10 },
          ],
          current_set: 3,
        },
      },
    };

    render(<VolleyballScoreboard matchData={completedMatch} canEdit={false} />);

    expect(screen.getByText(/11-6/)).toBeInTheDocument();
    expect(screen.getByText(/12-10/)).toBeInTheDocument();
  });
});
