import { describe, expect, it } from "vitest";
import type { MatchScenario } from "./types";
import football from "./football-benfica-sporting.json";
import futsal from "./futsal-brazil-argentina.json";
import basketball from "./basketball-benfica-porto-fiba.json";
import volleyball from "./volleyball-kairos-viana-liga-una.json";
import badminton from "./badminton-axelsen-vitidsarn-2024.json";
import rallyAndRacket from "./rally-and-racket-scenarios.json";

const ALL_SCENARIOS: MatchScenario[] = [
  football as unknown as MatchScenario,
  futsal as unknown as MatchScenario,
  basketball as unknown as MatchScenario,
  volleyball as unknown as MatchScenario,
  badminton as unknown as MatchScenario,
  ...(rallyAndRacket as unknown as MatchScenario[]),
];

const EXPECTED_SPORTS = [
  "Football",
  "Futsal",
  "Basketball",
  "Volleyball",
  "Beach Volleyball",
  "Badminton",
  "Table Tennis",
  "Pickleball",
  "Tennis",
  "Padel",
  "Ultimate Frisbee",
];

describe("Canonical Match Replay Scenarios (all 11 sports)", () => {
  it("covers all 11 supported sports with unique scenario IDs", () => {
    const sports = ALL_SCENARIOS.map((s) => s.sport_type);
    for (const sport of EXPECTED_SPORTS) {
      expect(sports).toContain(sport);
    }
    const ids = new Set(ALL_SCENARIOS.map((s) => s.id));
    expect(ids.size).toBe(ALL_SCENARIOS.length);
  });

  it.each(ALL_SCENARIOS)(
    "$sport_type ($id): replays events and reconciles final score, stats, and substitution rules",
    (scenario) => {
      const score = { home: 0, away: 0 };
      const stats = {
        yellow_cards: { home: 0, away: 0 },
        red_cards: { home: 0, away: 0 },
        corners: { home: 0, away: 0 },
        fouls: { home: 0, away: 0 },
        substitutions: { home: 0, away: 0 },
        timeouts: { home: 0, away: 0 },
        turnovers: { home: 0, away: 0 },
      };

      const footballSubbedIn = { home: new Set<string>(), away: new Set<string>() };
      const footballSubbedOut = { home: new Set<string>(), away: new Set<string>() };
      const rosterNames = {
        home: new Set(scenario.participants[0].players.map((p) => p.name)),
        away: new Set(scenario.participants[1].players.map((p) => p.name)),
      };

      for (const ev of scenario.events) {
        switch (ev.type) {
          case "goal":
            score[ev.side] += 1;
            if (ev.scorer) expect(rosterNames[ev.side].has(ev.scorer)).toBe(true);
            if (ev.assist) expect(rosterNames[ev.side].has(ev.assist)).toBe(true);
            break;
          case "point":
            score[ev.side] += ev.points ?? 1;
            if (ev.scorer) expect(rosterNames[ev.side].has(ev.scorer)).toBe(true);
            if (ev.assist) expect(rosterNames[ev.side].has(ev.assist)).toBe(true);
            break;
          case "undo":
            score[ev.side] = Math.max(0, score[ev.side] - (ev.points ?? 1));
            break;
          case "yellow_card":
            stats.yellow_cards[ev.side] += 1;
            if (ev.player) expect(rosterNames[ev.side].has(ev.player)).toBe(true);
            break;
          case "red_card":
            stats.red_cards[ev.side] += 1;
            if (ev.player) expect(rosterNames[ev.side].has(ev.player)).toBe(true);
            break;
          case "corner":
            stats.corners[ev.side] += 1;
            break;
          case "foul":
            stats.fouls[ev.side] += 1;
            if (ev.player) expect(rosterNames[ev.side].has(ev.player)).toBe(true);
            break;
          case "timeout":
            stats.timeouts[ev.side] += 1;
            break;
          case "turnover":
            stats.turnovers[ev.side] += 1;
            break;
          case "substitution":
            expect(rosterNames[ev.side].has(ev.player_out)).toBe(true);
            expect(rosterNames[ev.side].has(ev.player_in)).toBe(true);
            expect(ev.player_out).not.toBe(ev.player_in);
            // Enforce Football no-reentry rule
            if (scenario.sport_type === "Football") {
              expect(footballSubbedOut[ev.side].has(ev.player_out)).toBe(false);
              expect(footballSubbedIn[ev.side].has(ev.player_in)).toBe(false);
              footballSubbedOut[ev.side].add(ev.player_out);
              footballSubbedIn[ev.side].add(ev.player_in);
            }
            stats.substitutions[ev.side] += 1;
            break;
          default:
            break;
        }
      }

      // Every scenario must exercise at least one undo/correction
      expect(scenario.events.some((e) => e.type === "undo")).toBe(true);
      // Every scenario ends cleanly
      expect(scenario.events[scenario.events.length - 1]?.type).toBe("match_end");
      // Final score matches expected
      expect(score).toEqual(scenario.expected.final_score);

      // Reconcile expected stats where declared
      if (scenario.expected.stats) {
        for (const [key, expectedVal] of Object.entries(scenario.expected.stats)) {
          expect(stats[key as keyof typeof stats]).toEqual(expectedVal);
        }
      }
    }
  );
});
