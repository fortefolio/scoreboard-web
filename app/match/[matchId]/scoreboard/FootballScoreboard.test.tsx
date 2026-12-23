import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FootballScoreboard from "./FootballScoreboard";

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

const mockFootballMatch = {
  id: "match-football-1",
  sport_type: "Football",
  participants: [
    { name: "Sporting CP" },
    { name: "AC. Viseu" },
  ],
  scores: {
    current: { home: 0, away: 0 },
    football: {
      goals: [0, 0],
      period: "1ª Parte",
      elapsed_seconds: 0,
      is_clock_running: false,
      stoppage_minutes: 0,
      yellow_cards: { home: 0, away: 0 },
      red_cards: { home: 0, away: 0 },
      corners: { home: 0, away: 0 },
      fouls: { home: 0, away: 0 },
    },
  },
  tournaments: { name: "Taça de Portugal" },
  court: "Estádio José Alvalade",
};

describe("FootballScoreboard UI Interaction & Real Stats Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders teams, official badges, initial 0-0 digital score and clock", () => {
    render(<FootballScoreboard matchData={mockFootballMatch} canEdit={true} />);

    expect(screen.getAllByText("Sporting CP")[0]).toBeInTheDocument();
    expect(screen.getAllByText("AC. Viseu")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Football")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Taça de Portugal")[0]).toBeInTheDocument();
    expect(screen.getByText("00:00")).toBeInTheDocument();
  });

  it("handles goals (+1 GOAL) and score corrections (-1) with event dispatch", async () => {
    const user = userEvent.setup();
    render(<FootballScoreboard matchData={mockFootballMatch} canEdit={true} />);

    // Click +1 GOAL for Sporting CP (Home)
    const homeGoalBtn = screen.getAllByRole("button", { name: /\+1 GOAL/i })[0];
    await user.click(homeGoalBtn);

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledWith(
        "match_events",
        expect.arrayContaining([
          expect.objectContaining({
            match_id: "match-football-1",
            event_data: expect.objectContaining({
              type: "goal",
              side: "home",
            }),
          }),
        ])
      );
    });

    // Score a goal for AC Viseu (Away)
    const awayGoalBtn = screen.getAllByRole("button", { name: /\+1 GOAL/i })[1];
    await user.click(awayGoalBtn);

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledWith(
        "match_events",
        expect.arrayContaining([
          expect.objectContaining({
            match_id: "match-football-1",
            event_data: expect.objectContaining({
              type: "goal",
              side: "away",
            }),
          }),
        ])
      );
    });

    // Click -1 Correction for Home
    const homeUndoBtn = screen.getAllByRole("button", { name: /^-1$/i })[0];
    await user.click(homeUndoBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalled();
      expect(insertMock).toHaveBeenCalledWith(
        "match_events",
        expect.arrayContaining([
          expect.objectContaining({
            match_id: "match-football-1",
            event_data: expect.objectContaining({
              type: "correct_goal",
              side: "home",
            }),
          }),
        ])
      );
    });
  });

  it("registers discipline actions: Yellow Cards and Red Cards", async () => {
    const user = userEvent.setup();
    render(<FootballScoreboard matchData={mockFootballMatch} canEdit={true} />);

    // Add Yellow Card to Sporting CP
    const homeYellowBtn = screen.getAllByRole("button", { name: /^Yellow$/i })[0];
    await user.click(homeYellowBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              yellow_cards: { home: 1, away: 0 },
            }),
          }),
        })
      );
    });

    // Add Red Card to AC Viseu
    const awayRedBtn = screen.getAllByRole("button", { name: /^Red$/i })[1];
    await user.click(awayRedBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              red_cards: { home: 0, away: 1 },
            }),
          }),
        })
      );
    });
  });

  it("registers set piece and foul statistics (+Corner and +Foul)", async () => {
    const user = userEvent.setup();
    render(<FootballScoreboard matchData={mockFootballMatch} canEdit={true} />);

    // Add Corner to Sporting CP
    const homeCornerBtn = screen.getAllByRole("button", { name: /\+Corner/i })[0];
    await user.click(homeCornerBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              corners: { home: 1, away: 0 },
            }),
          }),
        })
      );
    });

    // Add Foul to AC Viseu
    const awayFoulBtn = screen.getAllByRole("button", { name: /\+Foul/i })[1];
    await user.click(awayFoulBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              fouls: { home: 0, away: 1 },
            }),
          }),
        })
      );
    });
  });

  it("switches match periods and increments stoppage time (+1m)", async () => {
    const user = userEvent.setup();
    render(<FootballScoreboard matchData={mockFootballMatch} canEdit={true} />);

    // Switch to 2ª Parte
    const secondHalfBtn = screen.getByRole("button", { name: /^(2ª Parte|2nd Half)$/i });
    await user.click(secondHalfBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              period: "2ª Parte",
              elapsed_seconds: 2700, // 45m
            }),
          }),
        })
      );
    });

    // Add stoppage time (+1m Compensação)
    const stoppageBtn = screen.getByRole("button", { name: /\+1m/i });
    await user.click(stoppageBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              stoppage_minutes: 1,
            }),
          }),
        })
      );
    });
  });

  it("auto-stops the clock when reaching configured halfMinutes (40m)", async () => {
    vi.useFakeTimers();
    const nearEndMatch = {
      ...mockFootballMatch,
      scores: {
        current: { home: 0, away: 0 },
        football: {
          ...mockFootballMatch.scores.football,
          elapsed_seconds: 2399,
          is_clock_running: true,
          clock_started_at: Date.now(),
        },
      },
    };

    render(<FootballScoreboard matchData={nearEndMatch} canEdit={true} halfMinutes={40} />);
    expect(screen.getByText("39:59")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    expect(screen.getByText("40:00")).toBeInTheDocument();
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          football: expect.objectContaining({
            elapsed_seconds: 2400,
            is_clock_running: false,
            clock_started_at: null,
          }),
        }),
      })
    );
    vi.useRealTimers();
  });

  it("shows Prol. and Penáltis period buttons according to tieBreaker and tracks penalty shootout", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <FootballScoreboard matchData={mockFootballMatch} canEdit={true} tieBreaker="none" />
    );
    expect(screen.queryByRole("button", { name: /^(Prol\.|ET)$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Penáltis|Pens)$/ })).not.toBeInTheDocument();

    rerender(
      <FootballScoreboard
        matchData={mockFootballMatch}
        canEdit={true}
        halfMinutes={40}
        extraTimeMinutes={10}
        tieBreaker="extra_time_and_penalties"
      />
    );
    const prolBtn = screen.getByRole("button", { name: /^(Prol\.|ET)$/ });
    const penBtn = screen.getByRole("button", { name: /^(Penáltis|Pens)$/ });
    expect(prolBtn).toBeInTheDocument();
    expect(penBtn).toBeInTheDocument();

    await user.click(prolBtn);
    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              period: "Prolongamento",
              went_to_extra_time: true,
              elapsed_seconds: 4800,
            }),
          }),
        })
      );
    });

    await user.click(penBtn);
    const plusPenBtn = screen.getAllByRole("button", { name: /\+1 Penalty/i })[0];
    await user.click(plusPenBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              penalties: { home: 1, away: 0 },
            }),
          }),
        })
      );
    });
  });

  it("normalizes numeric period '1' to '1ª Parte' and allows switching to '2ª Parte' and starting clock at 45:00", async () => {
    const user = userEvent.setup();
    const numericPeriodMatch = {
      ...mockFootballMatch,
      scores: {
        current: { home: 1, away: 0 },
        football: {
          ...mockFootballMatch.scores.football,
          period: "1",
          elapsed_seconds: 2700,
          is_clock_running: false,
        },
      },
    };

    render(<FootballScoreboard matchData={numericPeriodMatch} canEdit={true} halfMinutes={45} />);

    // Normalized to 1ª Parte and highlighted
    const firstHalfBtn = screen.getByRole("button", { name: /^(1ª Parte|1st Half)$/ });
    expect(firstHalfBtn.className).toContain("bg-surface-container");
    expect(screen.getByText("45:00")).toBeInTheDocument();

    // Switch to 2ª Parte
    const secondHalfBtn = screen.getByRole("button", { name: /^(2ª Parte|2nd Half)$/ });
    await user.click(secondHalfBtn);

    expect(secondHalfBtn.className).toContain("bg-surface-container");
    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              period: "2ª Parte",
              elapsed_seconds: 2700,
            }),
          }),
        })
      );
    });

    // Click Start — should start running in 2ª Parte instead of auto-stopping at 45:00
    const startBtn = screen.getByRole("button", { name: /play_arrow\s*Start/i });
    await user.click(startBtn);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              period: "2ª Parte",
              is_clock_running: true,
            }),
          }),
        })
      );
    });
  });

  it("recovers true wall-clock elapsed time and auto-stops after background-tab throttling", async () => {
    const startMs = 1_700_000_000_000;
    const dateNowSpy = vi.spyOn(Date, "now").mockReturnValue(startMs);
    const secondHalfMatch = {
      ...mockFootballMatch,
      scores: {
        current: { home: 1, away: 0 },
        football: {
          ...mockFootballMatch.scores.football,
          period: "2ª Parte",
          elapsed_seconds: 2700,
          is_clock_running: true,
          clock_started_at: startMs,
        },
      },
    };

    try {
      render(<FootballScoreboard matchData={secondHalfMatch} canEdit={true} halfMinutes={45} />);
      expect(screen.getByText("45:00")).toBeInTheDocument();

      // Simulate 50 minutes passing while browser throttled intervals in a background tab
      dateNowSpy.mockReturnValue(startMs + 50 * 60 * 1000);
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });

      expect(screen.getByText("90:00")).toBeInTheDocument();
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              elapsed_seconds: 5400,
              is_clock_running: false,
              clock_started_at: null,
            }),
          }),
        })
      );
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it("includes timer_started_at in clock_toggle and preserves clock_started_at across card/goal events", async () => {
    const user = userEvent.setup();
    const startMs = 1_700_000_000_000;
    const dateNowSpy = vi.spyOn(Date, "now").mockReturnValue(startMs);

    try {
      render(<FootballScoreboard matchData={mockFootballMatch} canEdit={true} halfMinutes={45} />);

      const startBtn = screen.getByRole("button", { name: /play_arrow\s*Start/i });
      await user.click(startBtn);

      await waitFor(() => {
        expect(insertMock).toHaveBeenCalledWith(
          "match_events",
          expect.arrayContaining([
            expect.objectContaining({
              event_data: expect.objectContaining({
                type: "clock_toggle",
                is_running: true,
                elapsed_seconds: 0,
                timer_started_at: startMs,
              }),
            }),
          ])
        );
      });

      // Advance wall clock by 95 seconds (01:35) and issue a yellow card
      dateNowSpy.mockReturnValue(startMs + 95_000);
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });
      expect(screen.getByText("01:35")).toBeInTheDocument();

      const yellowButtons = screen.getAllByRole("button", { name: /yellow|YC/i });
      await user.click(yellowButtons[0]);

      // Clock must NOT reset to 00:00 and must keep the original clock_started_at
      expect(screen.getByText("01:35")).toBeInTheDocument();
      await waitFor(() => {
        expect(updateMock).toHaveBeenLastCalledWith(
          expect.objectContaining({
            scores: expect.objectContaining({
              football: expect.objectContaining({
                is_clock_running: true,
                clock_started_at: startMs,
              }),
            }),
          })
        );
      });
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it("renders Ultimate Frisbee mode with target badge, pull flip, timeouts and turnovers without football cards", async () => {
    const user = userEvent.setup();
    const ultimateMatch = {
      ...mockFootballMatch,
      id: "ultimate-test-1",
      sport_type: "Ultimate Frisbee",
      participants: [{ name: "New York Empire" }, { name: "Chicago Union" }],
      settings: { points_per_set: 15, half_minutes: 50 },
      scores: {
        current: { home: 0, away: 0 },
        football: {
          goals: [0, 0],
          period: "1ª Parte",
          elapsed_seconds: 0,
          is_clock_running: false,
          timeouts: { home: 2, away: 2 },
          pulling_team: "home",
          turnovers: { home: 0, away: 0 },
        },
      },
    };

    render(<FootballScoreboard matchData={ultimateMatch} canEdit={true} halfMinutes={50} />);

    // Ultimate-native target/halftime badge and no football cards/corners
    expect(screen.getByText(/First to 15 · HT 8|Até 15 · Int 8/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /yellow card|amarelo|\bYC\b/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /red card|vermelho|\bRC\b/i })).toBeNull();

    // Home starts pulling, Away is on offense
    expect(screen.getByText(/PULLING|PULL/)).toBeInTheDocument();
    expect(screen.getByText(/Offense|Ataque/)).toBeInTheDocument();

    // Away scores -> pulling flips to Away
    const scoreButtons = screen.getAllByRole("button", { name: /Score|Ponto/i });
    await user.click(scoreButtons[1]);

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            current: { home: 0, away: 1 },
            football: expect.objectContaining({
              pulling_team: "away",
            }),
          }),
        })
      );
    });

    // Timeout decrements from 2 to 1
    const timeoutButtons = screen.getAllByRole("button", { name: /^TO \(2\)|^TO$/i });
    await user.click(timeoutButtons[0]);
    expect(screen.getAllByText("1/2").length).toBeGreaterThanOrEqual(2);

    // Turnover increments from 0 to 1
    const turnoverButtons = screen.getAllByRole("button", { name: /\+ Turnover|\+TO/i });
    await user.click(turnoverButtons[0]);
    await waitFor(() => {
      expect(updateMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            football: expect.objectContaining({
              turnovers: { home: 1, away: 0 },
            }),
          }),
        })
      );
    });
  });
});
