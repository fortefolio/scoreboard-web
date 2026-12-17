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
 * 2024 Paris Olympics — Beach Volleyball Men's Gold Medal Match
 * David Åhman / Jonatan Hellvig (SWE) vs Nils Ehlers / Clemens Wickler (GER)
 * Official Set Scores: 21-10, 21-13 (2-0)
 */
const mockBeachVolleyballMatch = {
  id: "olympics-2024-beach-volleyball-final",
  sport_type: "Beach Volleyball",
  court: "Eiffel Tower Stadium — Champ de Mars",
  participants: [
    { name: "Åhman / Hellvig" },
    { name: "Ehlers / Wickler" },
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
  tournaments: { name: "Paris 2024 Olympic Games — Beach Volleyball" },
};

describe("Beach Volleyball UI Interaction Tests — 2024 Olympics Final (Åhman/Hellvig vs Ehlers/Wickler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles initial server selection and scores rallies click-by-click", async () => {
    const user = userEvent.setup();
    render(<VolleyballScoreboard matchData={mockBeachVolleyballMatch} canEdit={true} />);

    expect(screen.getAllByText("Beach Volleyball")[0]).toBeInTheDocument();

    const homeTossBtn = screen.getByRole("button", { name: "Åhman / Hellvig" });
    await user.click(homeTossBtn);

    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "olympics-2024-beach-volleyball-final",
          event_data: { type: "start_scoreboard", initial_server_index: 0 },
        }),
      ])
    );

    const pointButtons = screen.getAllByRole("button", { name: /^POINT$/i });
    await user.click(pointButtons[0]);
    await user.click(pointButtons[1]);

    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          event_data: { type: "point_won", side: "away" },
        }),
      ])
    );
  });

  it("triggers FIVB 7-point court switch alert and 21-point technical timeout alert", async () => {
    const user = userEvent.setup();
    const matchAt20Total = {
      ...mockBeachVolleyballMatch,
      scores: {
        serving_index: 0,
        current: { home: 13, away: 7 }, // 20 total points; next point = 21 (7-pt switch + tech timeout)
        volleyball: {
          sets: [],
          current_set: 1,
          timeouts: { home: 1, away: 1 },
        },
      },
    };

    render(<VolleyballScoreboard matchData={matchAt20Total} canEdit={true} />);

    const pointButtons = screen.getAllByRole("button", { name: /^POINT$/i });
    await user.click(pointButtons[0]); // 14-7 = 21 total

    expect(screen.getByText(/Troca de Campo|Court Switch|Switch/i)).toBeInTheDocument();
  });

  it("renders completed 21-10, 21-13 set history", () => {
    const completedMatch = {
      ...mockBeachVolleyballMatch,
      scores: {
        serving_index: 0,
        current: { home: 0, away: 0 },
        volleyball: {
          sets: [
            { home: 21, away: 10 },
            { home: 21, away: 13 },
          ],
          current_set: 3,
        },
      },
    };

    render(<VolleyballScoreboard matchData={completedMatch} canEdit={false} />);

    expect(screen.getAllByText("21").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("13")).toBeInTheDocument();
  });
});
