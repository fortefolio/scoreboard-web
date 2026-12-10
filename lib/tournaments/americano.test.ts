import { describe, it, expect } from "vitest";
import { computeIndividualStandings } from "./americano";

describe("computeIndividualStandings (Web)", () => {
  const players = [
    { id: "p1", name: "João" },
    { id: "p2", name: "Pedro" },
    { id: "p3", name: "Tiago" },
    { id: "p4", name: "André" },
  ];

  it("aggregates points, diffs, and wins across rotating partner matches", () => {
    const matches = [
      {
        status: "completed",
        participants: [
          { name: "João / Pedro", players: ["João", "Pedro"], player_ids: ["p1", "p2"] },
          { name: "Tiago / André", players: ["Tiago", "André"], player_ids: ["p3", "p4"] },
        ],
        scores: { current: { home: 14, away: 10 } },
      },
      {
        status: "completed",
        participants: [
          { name: "João / Tiago", players: ["João", "Tiago"], player_ids: ["p1", "p3"] },
          { name: "Pedro / André", players: ["Pedro", "André"], player_ids: ["p2", "p4"] },
        ],
        scores: { current: { home: 15, away: 9 } },
      },
      {
        status: "scheduled",
        participants: [
          { name: "João / André", players: ["João", "André"], player_ids: ["p1", "p4"] },
          { name: "Pedro / Tiago", players: ["Pedro", "Tiago"], player_ids: ["p2", "p3"] },
        ],
        scores: { current: { home: 5, away: 5 } },
      },
    ];

    const standings = computeIndividualStandings(players, matches);
    expect(standings[0]).toMatchObject({ name: "João", points: 29, wins: 2, played: 2, diff: 10 });
    expect(standings[1]).toMatchObject({ name: "Tiago", points: 25, wins: 1, played: 2, diff: 2 });
    expect(standings[2]).toMatchObject({ name: "Pedro", points: 23, wins: 1, played: 2, diff: -2 });
    expect(standings[3]).toMatchObject({ name: "André", points: 19, wins: 0, played: 2, diff: -10 });
  });
});
