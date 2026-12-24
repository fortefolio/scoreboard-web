import { describe, it, expect } from "vitest";
import {
  SUPPORTED_SPORTS,
  getBackgroundSportSlug,
  getDefaultTournamentRules,
  isGoalBasedSport,
  isRacketGameSport,
  isRallySetSport,
} from "./sports";

describe("sports registry", () => {
  it("includes all 11 supported sports", () => {
    const values = SUPPORTED_SPORTS.map((s) => s.value);
    expect(values).toContain("Pickleball");
    expect(values).toContain("Badminton");
    expect(values).toContain("Table Tennis");
    expect(values).toContain("Futsal");
    expect(values).toContain("Ultimate Frisbee");
    expect(values).toHaveLength(11);
  });

  it("classifies scoring models accurately", () => {
    expect(isGoalBasedSport("Football")).toBe(true);
    expect(isGoalBasedSport("Futsal")).toBe(true);
    expect(isGoalBasedSport("Ultimate Frisbee")).toBe(true);
    expect(isGoalBasedSport("Basketball")).toBe(false);

    expect(isRacketGameSport("Tennis")).toBe(true);
    expect(isRacketGameSport("Padel")).toBe(true);
    expect(isRacketGameSport("Pickleball")).toBe(false);

    expect(isRallySetSport("Pickleball")).toBe(true);
    expect(isRallySetSport("Badminton")).toBe(true);
    expect(isRallySetSport("Table Tennis")).toBe(true);
  });

  it("provides sport-specific default rules and background asset fallbacks", () => {
    expect(getDefaultTournamentRules("Pickleball")).toMatchObject({ max_sets: 3, points_per_set: 11 });
    expect(getDefaultTournamentRules("Badminton")).toMatchObject({ max_sets: 3, points_per_set: 21, point_cap: 30 });
    expect(getDefaultTournamentRules("Table Tennis")).toMatchObject({ max_sets: 5, points_per_set: 11 });
    expect(getDefaultTournamentRules("Futsal")).toMatchObject({ half_minutes: 20 });
    expect(getDefaultTournamentRules("Ultimate Frisbee")).toMatchObject({
      half_minutes: 50,
      points_per_set: 15,
    });

    expect(getBackgroundSportSlug("Futsal")).toBe("futsal");
    expect(getBackgroundSportSlug("Ultimate Frisbee")).toBe("ultimate_frisbee");
    expect(getBackgroundSportSlug("Pickleball")).toBe("pickleball");
    expect(getBackgroundSportSlug("Badminton")).toBe("badminton");
    expect(getBackgroundSportSlug("Table Tennis")).toBe("table_tennis");
  });
});
