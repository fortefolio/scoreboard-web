import { describe, expect, it } from "vitest";
import {
  reorderParticipantSeeds,
  shuffleParticipantSeedsList,
  sortParticipantsBySeed,
} from "./seeding";

describe("Tournament seeding helpers", () => {
  it("sorts participants by numeric seed ascending, placing null seeds last by created_at", () => {
    const input = [
      { id: "c", seed: null, created_at: "2026-12-01T12:00:00Z" },
      { id: "b", seed: 2, created_at: "2026-12-01T10:00:00Z" },
      { id: "a", seed: 1, created_at: "2026-12-01T11:00:00Z" },
      { id: "d", seed: null, created_at: "2026-12-01T09:00:00Z" },
    ];

    expect(sortParticipantsBySeed(input).map((p) => p.id)).toEqual([
      "a",
      "b",
      "d",
      "c",
    ]);
  });

  it("moves a participant seed up or down and re-indexes seeds 1..N", () => {
    const input = [
      { id: "p1", seed: 1 },
      { id: "p2", seed: 2 },
      { id: "p3", seed: 3 },
    ];

    const movedUp = reorderParticipantSeeds(input, 2, -1);
    expect(movedUp).toEqual([
      { id: "p1", seed: 1 },
      { id: "p3", seed: 2 },
      { id: "p2", seed: 3 },
    ]);

    const movedDown = reorderParticipantSeeds(input, 0, 1);
    expect(movedDown).toEqual([
      { id: "p2", seed: 1 },
      { id: "p1", seed: 2 },
      { id: "p3", seed: 3 },
    ]);

    expect(reorderParticipantSeeds(input, 0, -1)).toBeNull();
    expect(reorderParticipantSeeds(input, 2, 1)).toBeNull();
  });

  it("shuffles participants deterministically with custom rng and assigns contiguous seeds 1..N", () => {
    const input = [
      { id: "p1", seed: 1 },
      { id: "p2", seed: 2 },
      { id: "p3", seed: 3 },
      { id: "p4", seed: 4 },
    ];

    const result = shuffleParticipantSeedsList(input, () => 0);
    expect(result.map((p) => p.id).sort()).toEqual(["p1", "p2", "p3", "p4"]);
    expect(result.map((p) => p.seed)).toEqual([1, 2, 3, 4]);
    // Original input is not mutated
    expect(input.map((p) => p.seed)).toEqual([1, 2, 3, 4]);
  });
});
