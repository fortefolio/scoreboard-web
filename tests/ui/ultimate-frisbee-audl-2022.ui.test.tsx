import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
 * 2022 AUDL (now UFA) Championship Game — August 27, 2022 (Madison, WI)
 * New York Empire 22 - 14 Chicago Union (Empire finished 15-0 undefeated)
 * Real box score stats (watchufa.com):
 * - New York Empire: 8 turnovers; leaders: John Lithio (5G, 2B), Ryan Osgar (5G),
 *   Jack Williams (5A), Charles Weinberg (5A), Marques Brownlee (MKBHD) on roster
 * - Chicago Union: 17 turnovers; leaders: Pawel Janas (3G, 3A), Ross Barker (3G), Jeff Weis (3A)
 */
const mockAudlChampionshipMatch = {
  id: "audl-2022-championship-final",
  sport_type: "Ultimate Frisbee",
  court: "Breese Stevens Field — Madison, WI",
  participants: [
    {
      name: "New York Empire",
      players: [
        { id: "ny-jack", name: "Jack Williams", number: 12, role: "starter" },
        { id: "ny-osgar", name: "Ryan Osgar", number: 17, role: "starter" },
        { id: "ny-lithio", name: "John Lithio", number: 45, role: "starter" },
        { id: "ny-weinberg", name: "Charles Weinberg", number: 18, role: "starter" },
        { id: "ny-mkbhd", name: "Marques Brownlee", number: 97, role: "sub" },
      ],
    },
    {
      name: "Chicago Union",
      players: [
        { id: "chi-janas", name: "Pawel Janas", number: 44, role: "starter" },
        { id: "chi-weis", name: "Jeff Weis", number: 11, role: "starter" },
        { id: "chi-barker", name: "Ross Barker", number: 10, role: "starter" },
      ],
    },
  ],
  settings: { points_per_set: 22, half_minutes: 24 },
  scores: {
    current: { home: 20, away: 13 },
    goals: [20, 13],
    football: {
      goals: [20, 13],
      period: "2ª Parte",
      elapsed_seconds: 2800,
      stoppage_minutes: 0,
      is_clock_running: false,
      timeouts: { home: 2, away: 1 },
      pulling_team: "away",
      turnovers: { home: 8, away: 16 },
    },
  },
  tournaments: { name: "AUDL Championship 2022" },
};

describe("Ultimate Frisbee UI Interaction Tests — 2022 AUDL Championship Final (New York Empire 22-14 Chicago Union)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders real teams, target/halftime badge, pull indicator, timeouts and turnovers without football cards", () => {
    render(
      <FootballScoreboard
        matchData={mockAudlChampionshipMatch}
        canEdit={true}
        halfMinutes={24}
        isPro={true}
      />
    );

    expect(screen.getAllByText("Ultimate Frisbee")[0]).toBeInTheDocument();
    expect(screen.getAllByText("New York Empire")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Chicago Union")[0]).toBeInTheDocument();
    expect(screen.getByText(/First to 22 · HT 11|Até 22 · Int 11/)).toBeInTheDocument();
    expect(screen.getAllByText("2/2").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("1/2").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole("button", { name: /yellow card|amarelo|\bYC\b/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /red card|vermelho|\bRC\b/i })).toBeNull();
  });

  it("replays the final stretch to 22-14 with Chicago's 17th turnover and pull flipping to New York Empire", async () => {
    const user = userEvent.setup();
    render(
      <FootballScoreboard
        matchData={mockAudlChampionshipMatch}
        canEdit={true}
        halfMinutes={24}
        isPro={true}
      />
    );

    // Record Chicago Union's 17th turnover (real final total: 8 vs 17)
    const turnoverBtns = screen.getAllByRole("button", { name: /\+ Turnover|\+TO/i });
    await user.click(turnoverBtns[1]);
    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              turnovers: { home: 8, away: 17 },
            }),
          }),
        })
      );
    });

    // Chicago scores to make it 20-14 -> pulling remains Chicago
    const scoreBtns = screen.getAllByRole("button", { name: /Score|Ponto/i });
    await user.click(scoreBtns[1]);

    // New York Empire scores twice to reach 22-14 -> pulling flips to New York Empire
    await user.click(scoreBtns[0]);
    await user.click(scoreBtns[0]);

    await waitFor(() => {
      expect(updateMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            current: { home: 22, away: 14 },
            football: expect.objectContaining({
              goals: [22, 14],
              pulling_team: "home",
              is_clock_running: false,
            }),
          }),
        })
      );
      expect(screen.getByText(/Target reached \(22\) · Final|Meta atingida \(22\) · Final/)).toBeInTheDocument();
      expect(screen.getByText(/Are you sure you want to end this Ultimate Frisbee match\?|Tens a certeza que queres terminar este jogo de Ultimate Frisbee\?/)).toBeInTheDocument();
    });
  });
});
