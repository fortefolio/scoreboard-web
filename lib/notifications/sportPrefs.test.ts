import { describe, it, expect } from "vitest";
import { SUPPORTED_SPORTS } from "@/lib/sports";
import {
  buildDefaultPerSportPrefs,
  resolvePerSportPrefs,
  getSportNotifStatusLabel,
} from "./sportPrefs";

describe("sportPrefs (Web)", () => {
  it("creates enabled-by-default entries for all 10 supported sports", () => {
    const defaults = buildDefaultPerSportPrefs();
    expect(Object.keys(defaults)).toHaveLength(SUPPORTED_SPORTS.length);
    for (const s of SUPPORTED_SPORTS) {
      expect(defaults[s.slug].enabled).toBe(true);
    }
    expect(defaults.tennis).toEqual({ enabled: true, sets: true, games: false });
    expect(defaults.badminton).toEqual({ enabled: true, sets: true, points: false });
    expect(defaults.futsal).toEqual({ enabled: true, goals: true, cards: true });
    expect(defaults.basketball).toEqual({ enabled: true, points: true, quarters: true });
  });

  it("resolves partial by_sport overrides independently", () => {
    const resolved = resolvePerSportPrefs({
      by_sport: {
        table_tennis: { enabled: false },
        tennis: { enabled: true, games: true },
      },
    });
    expect(resolved.table_tennis.enabled).toBe(false);
    expect(resolved.badminton.enabled).toBe(true);
    expect(resolved.tennis).toEqual({ enabled: true, sets: true, games: true });
  });

  it("formats status labels accurately in EN and PT", () => {
    expect(getSportNotifStatusLabel({ enabled: false, sets: true }, "rally_sets", "en")).toEqual({
      label: "Muted",
      active: false,
    });
    expect(getSportNotifStatusLabel({ enabled: true, sets: true, points: false }, "rally_sets", "en")).toEqual({
      label: "Sets only",
      active: true,
    });
    expect(getSportNotifStatusLabel({ enabled: true, goals: true, cards: true }, "goals", "pt")).toEqual({
      label: "Tudo ativo",
      active: true,
    });
  });
});
