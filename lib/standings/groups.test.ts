import { describe, it, expect } from "vitest";
import { calculateStandings, type GroupMatch } from "./groups";

describe("calculateStandings", () => {
  it("calculates Football/Futsal wins, draws, 3/1/0 points, and goal difference", () => {
    const matches: GroupMatch[] = [
      {
        group_label: "League",
        sport_type: "Futsal",
        status: "completed",
        participants: [{ name: "Benfica" }, { name: "Sporting" }],
        scores: { current: { home: 3, away: 1 } },
      },
      {
        group_label: "League",
        sport_type: "Futsal",
        status: "completed",
        participants: [{ name: "Sporting" }, { name: "Porto" }],
        scores: { current: { home: 2, away: 2 } },
      },
    ];

    const rows = calculateStandings(matches);
    const byName = Object.fromEntries(rows.map((r) => [r.team_name, r]));

    expect(byName["Benfica"]).toMatchObject({
      played: 1,
      wins: 1,
      draws: 0,
      losses: 0,
      points: 3,
      points_for: 3,
      points_against: 1,
      point_diff: 2,
    });
    expect(byName["Sporting"]).toMatchObject({
      played: 2,
      wins: 0,
      draws: 1,
      losses: 1,
      points: 1,
      points_for: 3,
      points_against: 5,
      point_diff: -2,
    });
    expect(byName["Porto"]).toMatchObject({
      played: 1,
      wins: 0,
      draws: 1,
      losses: 0,
      points: 1,
      point_diff: 0,
    });
  });

  it("credits walkover (W.O.) without fabricating set or goal scores", () => {
    const matches: GroupMatch[] = [
      {
        group_label: "A",
        sport_type: "Pickleball",
        status: "completed",
        participants: [{ name: "Alice" }, { name: "Bob" }],
        scores: { walkover: true, winner_index: 0 },
      },
    ];

    const rows = calculateStandings(matches);
    const byName = Object.fromEntries(rows.map((r) => [r.team_name, r]));

    expect(byName["Alice"]).toMatchObject({
      played: 1,
      wins: 1,
      losses: 0,
      points: 2,
      total_sets_won: 0,
      total_sets_lost: 0,
      point_diff: 0,
    });
    expect(byName["Bob"]).toMatchObject({
      played: 1,
      wins: 0,
      losses: 1,
      points: 0,
    });
  });

  it("calculates set-based standings for Badminton / Table Tennis", () => {
    const matches: GroupMatch[] = [
      {
        group_label: "A",
        sport_type: "Badminton",
        status: "completed",
        participants: [{ name: "Player 1" }, { name: "Player 2" }],
        scores: {
          sets: [
            { home: 21, away: 15 },
            { home: 18, away: 21 },
            { home: 21, away: 12 },
          ],
        },
      },
    ];

    const rows = calculateStandings(matches);
    const byName = Object.fromEntries(rows.map((r) => [r.team_name, r]));

    expect(byName["Player 1"]).toMatchObject({
      played: 1,
      wins: 1,
      losses: 0,
      total_sets_won: 2,
      total_sets_lost: 1,
      point_diff: 1,
    });
    expect(byName["Player 2"]).toMatchObject({
      played: 1,
      wins: 0,
      losses: 1,
      total_sets_won: 1,
      total_sets_lost: 2,
      point_diff: -1,
    });
  });
});
