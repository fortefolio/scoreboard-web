import { describe, expect, it } from "vitest";
import { computeMatchStats, computePlayerStats } from "./computeMatchStats";

describe("computeMatchStats", () => {
  it("computes Tennis stats from scores and events", () => {
    const res = computeMatchStats(
      {
        sport_type: "Tennis",
        scores: {
          tennis: {
            stats: {
              aces: { home: 5, away: 2 },
              double_faults: { home: 1, away: 3 },
            },
            detailed_stats: {
              home: { Winner: 12, "Unforced Error": 7 },
              away: { Winner: 8, "Unforced Error": 10 },
            },
          },
        },
      },
      [
        { event_data: { type: "point_won", side: "home" } },
        { event_data: { type: "point_won", side: "home" } },
        { event_data: { type: "point_won", side: "away" } },
      ]
    );

    expect(res.sportGroup).toBe("tennis");
    expect(res.hasData).toBe(true);
    const byKey = Object.fromEntries(res.rows.map((r) => [r.key, r]));
    expect(byKey.points_won.home).toBe(2);
    expect(byKey.points_won.away).toBe(1);
    expect(byKey.aces.home).toBe(5);
    expect(byKey.double_faults.away).toBe(3);
    expect(byKey.winners.home).toBe(12);
    expect(byKey.unforced_errors.away).toBe(10);
  });

  it("computes Volleyball stats from sets and event stat_tag fallback", () => {
    const res = computeMatchStats(
      {
        sport_type: "Volleyball",
        scores: {
          current: { home: 10, away: 8 },
          sets: [{ home: 25, away: 20 }],
        },
      },
      [
        { event_data: { type: "stat_tag", side: "home", stat_tag: "Spike" } },
        { event_data: { type: "stat_tag", side: "home", stat_tag: "Spike" } },
        { event_data: { type: "stat_tag", side: "away", stat_tag: "Block" } },
      ]
    );

    expect(res.sportGroup).toBe("volleyball");
    expect(res.hasData).toBe(true);
    const byKey = Object.fromEntries(res.rows.map((r) => [r.key, r]));
    expect(byKey.points_won.home).toBe(35);
    expect(byKey.points_won.away).toBe(28);
    expect(byKey.spikes.home).toBe(2);
    expect(byKey.blocks.away).toBe(1);
  });

  it("computes Basketball stats supporting both point_scored and score event types", () => {
    const res = computeMatchStats(
      {
        sport_type: "Basketball",
        scores: {
          current: { home: 6, away: 5 },
          basketball: { fouls: { home: 2, away: 1 } },
        },
      },
      [
        { event_data: { type: "point_scored", side: "home", points: 3 } },
        { event_data: { type: "score", side: "home", points: 3 } },
        { event_data: { type: "score", side: "away", points: 2 } },
        { event_data: { type: "point_scored", side: "away", points: 3 } },
      ]
    );

    expect(res.sportGroup).toBe("basketball");
    expect(res.hasData).toBe(true);
    const byKey = Object.fromEntries(res.rows.map((r) => [r.key, r]));
    expect(byKey.fg3.home).toBe(2);
    expect(byKey.fg2.away).toBe(1);
    expect(byKey.fg3.away).toBe(1);
    expect(byKey.fouls.home).toBe(2);
  });

  it("computes Football stats cleanly", () => {
    const res = computeMatchStats(
      {
        sport_type: "Football",
        scores: {
          current: { home: 2, away: 1 },
          football: {
            yellow_cards: { home: 1, away: 2 },
            red_cards: { home: 0, away: 1 },
            corners: { home: 5, away: 3 },
            fouls: { home: 8, away: 11 },
          },
        },
      },
      []
    );

    expect(res.sportGroup).toBe("football");
    expect(res.hasData).toBe(true);
    const byKey = Object.fromEntries(res.rows.map((r) => [r.key, r]));
    expect(byKey.goals.home).toBe(2);
    expect(byKey.yellow_cards.away).toBe(2);
    expect(byKey.red_cards.away).toBe(1);
    expect(byKey.corners.home).toBe(5);
    expect(byKey.fouls.away).toBe(11);
  });

  it("computes player stats for basketball and football attributed events", () => {
    const bball = computePlayerStats(
      { sport_type: "Basketball" },
      [
        { event_data: { type: "point_scored", side: "home", points: 3, scorer_name: "Ana" } },
        { event_data: { type: "score", side: "home", points: 2, scorer_name: "Ana" } },
        { event_data: { type: "score", side: "away", points: 2, scorer_name: "Bruno" } },
      ]
    );
    expect(bball).toEqual([
      { name: "Ana", side: "home", points: 5, assists: 0, yellowCards: 0, redCards: 0 },
      { name: "Bruno", side: "away", points: 2, assists: 0, yellowCards: 0, redCards: 0 },
    ]);

    const fb = computePlayerStats(
      { sport_type: "Football" },
      [
        { event_data: { type: "goal", side: "home", scorer_name: "Diogo", assist_name: "Rafa" } },
        { event_data: { type: "yellow_card", side: "away", player_name: "Pepe" } },
      ]
    );
    expect(fb).toEqual([
      { name: "Diogo", side: "home", points: 1, assists: 0, yellowCards: 0, redCards: 0 },
      { name: "Rafa", side: "home", points: 0, assists: 1, yellowCards: 0, redCards: 0 },
      { name: "Pepe", side: "away", points: 0, assists: 0, yellowCards: 1, redCards: 0 },
    ]);
  });
});
