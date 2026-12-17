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
 * 2024 Paris Olympics — Badminton Men's Singles Final
 * Viktor Axelsen (DEN) vs Kunlavut Vitidsarn (THA)
 * Official Set Scores: 21-11, 21-11 (2-0)
 */
const mockBadmintonFinalMatch = {
  id: "olympics-2024-badminton-ms-final",
  sport_type: "Badminton",
  court: "Porte de La Chapelle Arena — Court 1",
  participants: [
    { name: "Viktor Axelsen" },
    { name: "Kunlavut Vitidsarn" },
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
  tournaments: { name: "Paris 2024 Olympic Games — Badminton" },
};

describe("Badminton UI Interaction Tests — 2024 Olympics Final (Axelsen vs Vitidsarn)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles initial service selection for Viktor Axelsen", async () => {
    const user = userEvent.setup();
    render(<VolleyballScoreboard matchData={mockBadmintonFinalMatch} canEdit={true} />);

    expect(screen.getAllByText("Viktor Axelsen")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Kunlavut Vitidsarn")[0]).toBeInTheDocument();

    const axelsenTossBtn = screen.getByRole("button", { name: "Viktor Axelsen" });
    await user.click(axelsenTossBtn);

    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "olympics-2024-badminton-ms-final",
          event_data: { type: "start_scoreboard", initial_server_index: 0 },
        }),
      ])
    );
  });

  it("replays Set 1 rallies click-by-click, handles 30-point cap banner, and -1 correction", async () => {
    const user = userEvent.setup();
    const matchInProgress = {
      ...mockBadmintonFinalMatch,
      scores: {
        serving_index: 0,
        current: { home: 29, away: 29 },
        volleyball: {
          sets: [],
          current_set: 1,
          timeouts: { home: 2, away: 2 },
        },
      },
    };

    render(<VolleyballScoreboard matchData={matchInProgress} canEdit={true} />);

    // At 29-29 in Badminton, the 30-point cap banner is shown
    expect(screen.getByText(/30/)).toBeInTheDocument();

    const pointButtons = screen.getAllByRole("button", { name: /^POINT$/i });
    await user.click(pointButtons[0]);

    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "olympics-2024-badminton-ms-final",
          event_data: { type: "point_won", side: "home" },
        }),
      ])
    );

    // Undo point (-1)
    const undoButtons = screen.getAllByRole("button", { name: /^-1$/i });
    await user.click(undoButtons[0]);

    expect(updateMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          current: { home: 29, away: 29 },
        }),
      })
    );
  });

  it("renders completed 21-11, 21-11 set history and match summary", () => {
    const completedMatch = {
      ...mockBadmintonFinalMatch,
      scores: {
        serving_index: 0,
        current: { home: 0, away: 0 },
        volleyball: {
          sets: [
            { home: 21, away: 11 },
            { home: 21, away: 11 },
          ],
          current_set: 3,
        },
      },
    };

    render(<VolleyballScoreboard matchData={completedMatch} canEdit={false} />);

    expect(screen.getAllByText("21").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("11").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Set 1/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Set 2/i).length).toBeGreaterThan(0);
  });
});
