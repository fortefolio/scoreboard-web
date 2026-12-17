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
 * 2024 Paris Olympics — Table Tennis Men's Singles Final
 * Fan Zhendong (CHN) vs Truls Möregårdh (SWE)
 * Official Set Scores: 7-11, 11-9, 11-9, 11-8, 11-8 (4-1)
 */
const mockTableTennisMatch = {
  id: "olympics-2024-table-tennis-ms-final",
  sport_type: "Table Tennis",
  court: "South Paris Arena 4 — Table 1",
  participants: [
    { name: "Fan Zhendong" },
    { name: "Truls Möregårdh" },
  ],
  scores: {
    serving_index: null,
    current: { home: 0, away: 0 },
    volleyball: {
      sets: [],
      current_set: 1,
      timeouts: { home: 1, away: 1 },
    },
  },
  tournaments: { name: "Paris 2024 Olympic Games — Table Tennis" },
};

describe("Table Tennis UI Interaction Tests — 2024 Olympics Final (Fan Zhendong vs Truls Möregårdh)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles initial server selection and click-by-click point scoring", async () => {
    const user = userEvent.setup();
    render(<VolleyballScoreboard matchData={mockTableTennisMatch} canEdit={true} />);

    const fanTossBtn = screen.getByRole("button", { name: "Fan Zhendong" });
    await user.click(fanTossBtn);

    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "olympics-2024-table-tennis-ms-final",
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

    // Undo point (-1)
    const undoButtons = screen.getAllByRole("button", { name: /^-1$/i });
    await user.click(undoButtons[1]);

    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          current: { home: 1, away: 0 },
        }),
      })
    );
  });

  it("renders completed 4-1 set history (7-11, 11-9, 11-9, 11-8, 11-8)", () => {
    const completedMatch = {
      ...mockTableTennisMatch,
      scores: {
        serving_index: 0,
        current: { home: 0, away: 0 },
        volleyball: {
          sets: [
            { home: 7, away: 11 },
            { home: 11, away: 9 },
            { home: 11, away: 9 },
            { home: 11, away: 8 },
            { home: 11, away: 8 },
          ],
          current_set: 6,
        },
      },
    };

    render(<VolleyballScoreboard matchData={completedMatch} canEdit={false} />);

    expect(screen.getAllByText("11").length).toBeGreaterThanOrEqual(5);
    expect(screen.getAllByText(/Set 1/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Set 5/i).length).toBeGreaterThan(0);
  });
});
