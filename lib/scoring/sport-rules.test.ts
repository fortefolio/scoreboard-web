import { describe, expect, it } from "vitest";
import {
  calculateVolleyballScore,
  createInitialVolleyballScores,
  type VolleyballScoresState,
} from "./volleyball-engine";
import { calculateTennisScore, createInitialTennisScores } from "./tennis-engine";

describe("Sport-Specific Rally & Racket Scoring Rules", () => {
  it("Pickleball singles side-out scoring: only serving team scores, receiver win triggers side-out with 0 pts", () => {
    let state = createInitialVolleyballScores(0); // Home serving
    const rules = { sport_type: "Pickleball" };

    // Home scores while serving -> 1-0, Home keeps serve
    state = calculateVolleyballScore(state, "home", rules);
    expect(state.current).toEqual({ home: 1, away: 0 });
    expect(state.serving_index).toBe(0);

    // Away wins rally while receiving -> side-out, score stays 1-0, Away serves
    state = calculateVolleyballScore(state, "away", rules);
    expect(state.current).toEqual({ home: 1, away: 0 });
    expect(state.serving_index).toBe(1);
    expect(state.volleyball.last_rally_sideout).toBe(true);

    // Away scores while serving -> 1-1
    state = calculateVolleyballScore(state, "away", rules);
    expect(state.current).toEqual({ home: 1, away: 1 });
  });

  it("Pickleball doubles Server 1 / Server 2 rotation", () => {
    let state: VolleyballScoresState = { ...createInitialVolleyballScores(0), server_number: 2 };
    const rules = { sport_type: "Pickleball", is_doubles: true };

    // Initial 0-0-2: receiving team wins rally -> side-out to Away Server 1
    state = calculateVolleyballScore(state, "away", rules);
    expect(state.current).toEqual({ home: 0, away: 0 });
    expect(state.serving_index).toBe(1);
    expect(state.server_number).toBe(1);

    // Home wins rally vs Away Server 1 -> stays Away, rotates to Server 2
    state = calculateVolleyballScore(state, "home", rules);
    expect(state.current).toEqual({ home: 0, away: 0 });
    expect(state.serving_index).toBe(1);
    expect(state.server_number).toBe(2);
  });

  it("Table Tennis alternates serve every 2 points, and every 1 point from 10-10 deuce", () => {
    let state = createInitialVolleyballScores(0);
    const rules = { sport_type: "Table Tennis" };

    // Point 1 (1-0) -> still server 0
    state = calculateVolleyballScore(state, "home", rules);
    expect(state.serving_index).toBe(0);

    // Point 2 (2-0) -> flips to server 1
    state = calculateVolleyballScore(state, "home", rules);
    expect(state.serving_index).toBe(1);

    // Point 3 (2-1) -> still server 1
    state = calculateVolleyballScore(state, "away", rules);
    expect(state.serving_index).toBe(1);

    // Point 4 (2-2) -> flips back to server 0
    state = calculateVolleyballScore(state, "away", rules);
    expect(state.serving_index).toBe(0);

    // At 10-10 deuce, alternates every 1 point
    const deuceState = {
      ...createInitialVolleyballScores(0),
      current: { home: 10, away: 10 },
      volleyball: { ...createInitialVolleyballScores(0).volleyball, initial_set_server: 0 as const },
    };
    const after11_10 = calculateVolleyballScore(deuceState, "home", rules);
    expect(after11_10.serving_index).toBe(1);
    const after11_11 = calculateVolleyballScore(after11_10, "away", rules);
    expect(after11_11.serving_index).toBe(0);
  });

  it("Badminton enforces 30-point hard cap and 11-point deciding set court switch", () => {
    const rules = { sport_type: "Badminton" };
    const capState = {
      ...createInitialVolleyballScores(0),
      current: { home: 29, away: 29 },
    };
    const wonAt30 = calculateVolleyballScore(capState, "home", rules);
    expect(wonAt30.sets[0]).toMatchObject({ home: 30, away: 29 });

    const decidingState = {
      ...createInitialVolleyballScores(0),
      sets: [
        { team1: 21, team2: 15, home: 21, away: 15 },
        { team1: 15, team2: 21, home: 15, away: 21 },
      ],
      current_set: 3,
      current: { home: 10, away: 8 },
    };
    const at11 = calculateVolleyballScore(decidingState, "home", rules);
    expect(at11.volleyball.change_ends).toBe(true);
  });

  it("Tennis Super-Tiebreak sets is_tiebreak = true and respects match_tiebreak_points", () => {
    const rules = { max_sets: 3, match_tiebreak: true, match_tiebreak_points: 10 };
    const init = createInitialTennisScores(0);
    const decidingTbStart = {
      ...init,
      tennis: {
        ...init.tennis,
        sets: [
          { home: 6, away: 4 },
          { home: 4, away: 6 },
        ],
        current_set: 3,
        is_tiebreak: true,
        points: [9, 7] as [number, number],
      },
    };
    const afterWin = calculateTennisScore(decidingTbStart, 0, rules);
    expect(afterWin.match_won).toBe(true);
    expect(afterWin.tennis.sets[2]).toMatchObject({
      home: 1,
      away: 0,
      tiebreak: { home: 10, away: 7 },
    });

    const inProgressTb = calculateTennisScore(
      {
        ...decidingTbStart,
        tennis: { ...decidingTbStart.tennis, points: [4, 4] },
      },
      0,
      rules
    );
    expect(inProgressTb.tennis.is_tiebreak).toBe(true);
  });

  it("Volleyball Best-of-5 stays ongoing past 16-7 in Set 3 and keeps set_scores lightweight", () => {
    const rules = {
      sport_type: "Volleyball",
      max_sets: 5,
      points_per_set: 25,
      deciding_set_points: 15,
    };
    const set3At15 = {
      ...createInitialVolleyballScores(0),
      sets: [
        {
          team1: 26,
          team2: 24,
          home: 26,
          away: 24,
          rallies_history: [
            {
              rally_number: 1,
              server: 0 as const,
              winner: 0 as const,
              is_sideout: false,
              is_break_point: true,
              score_after: { home: 1, away: 0 },
            },
          ],
        },
        { team1: 24, team2: 26, home: 24, away: 26 },
      ],
      set_scores: [
        { team1: 26, team2: 24, home: 26, away: 24 },
        { team1: 24, team2: 26, home: 24, away: 26 },
      ],
      final_sets: [1, 1] as [number, number],
      current_set: 3,
      current: { home: 15, away: 7 },
    };

    const at16 = calculateVolleyballScore(set3At15, "home", rules);
    expect(at16.match_won).toBe(false);
    expect(at16.current_set).toBe(3);
    expect(at16.final_sets).toEqual([1, 1]);
    expect(at16.current).toEqual({ home: 16, away: 7 });
    // Ensure set_scores stays lightweight (no duplicated rallies_history)
    expect(at16.set_scores[0]).toEqual({ team1: 26, team2: 24, home: 26, away: 24 });
    expect((at16.set_scores[0] as any).rallies_history).toBeUndefined();
  });
});
