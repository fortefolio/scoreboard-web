import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FootballScoreboard from "@/app/match/[matchId]/scoreboard/FootballScoreboard";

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
 * 2024 FIFA Futsal World Cup Final (Humo Arena, Tashkent — 6 Oct 2024)
 * Brazil 2 - 1 Argentina
 * Goals: Ferrão (6'), Rafa (13'), Matías Rosa (39')
 */
const mockFutsalFinalMatch = {
  id: "fifa-futsal-wc-2024-final",
  sport_type: "Futsal",
  court: "Humo Arena — Tashkent",
  participants: [
    { name: "Brazil" },
    { name: "Argentina" },
  ],
  scores: {
    goals: [0, 0],
    football: {
      goals: [0, 0],
      period: "1ª Parte",
      elapsed_seconds: 300, // 5:00 in 1st half (Ferrão scores in 6th min)
      stoppage_minutes: 0,
      is_clock_running: false,
      yellow_cards: { home: 0, away: 0 },
      red_cards: { home: 0, away: 0 },
      corners: { home: 0, away: 0 },
      fouls: { home: 0, away: 0 },
    },
  },
  tournaments: { name: "FIFA Futsal World Cup 2024" },
};

describe("Futsal UI Interaction Tests — 2024 FIFA Futsal World Cup Final (Brazil 2-1 Argentina)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders teams and 20-minute half configuration", () => {
    render(<FootballScoreboard matchData={mockFutsalFinalMatch} canEdit={true} halfMinutes={20} />);

    expect(screen.getAllByText("Futsal")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Brazil")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Argentina")[0]).toBeInTheDocument();
    expect(screen.getByText("15:00")).toBeInTheDocument();
  });

  it("replays Brazil 2-1 Argentina goals (Ferrão 6', Rafa 13', Matías Rosa 39') and accumulated fouls", async () => {
    const user = userEvent.setup();
    render(<FootballScoreboard matchData={mockFutsalFinalMatch} canEdit={true} halfMinutes={20} />);

    const goalBtns = screen.getAllByRole("button", { name: /\+1 GOAL/i });
    const brazilGoalBtn = goalBtns[0];
    const argentinaGoalBtn = goalBtns[1];

    // 1-0 Brazil (6th minute)
    await user.click(brazilGoalBtn);
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "fifa-futsal-wc-2024-final",
          event_data: { type: "goal", side: "home", period: "1ª Parte", minute: 6 },
        }),
      ])
    );

    // 2-0 Brazil
    await user.click(brazilGoalBtn);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          goals: [2, 0],
        }),
      })
    );

    // 2-1 Argentina
    await user.click(argentinaGoalBtn);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          goals: [2, 1],
        }),
      })
    );

    // Record fouls (+F)
    const foulBtns = screen.getAllByRole("button", { name: /\+F/i });
    await user.click(foulBtns[0]);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          football: expect.objectContaining({
            fouls: { home: 1, away: 0 },
          }),
        }),
      })
    );
  });
});
