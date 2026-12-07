import { describe, expect, it } from "vitest";
import {
  computeFootballElapsedSeconds,
  formatFootballClock,
  getFootballHalfCapSeconds,
} from "./footballClock";

describe("footballClock", () => {
  it("formats seconds into MM:SS", () => {
    expect(formatFootballClock(0)).toBe("00:00");
    expect(formatFootballClock(85)).toBe("01:25");
    expect(formatFootballClock(2400)).toBe("40:00");
  });

  it("recovers elapsed time from clock_started_at when running", () => {
    const startedAt = 1_700_000_000_000;
    const now = startedAt + 25_000;
    expect(
      computeFootballElapsedSeconds(
        { elapsed_seconds: 60, is_clock_running: true, clock_started_at: startedAt },
        now
      )
    ).toBe(85);
  });

  it("does not add time when clock is paused", () => {
    const startedAt = 1_700_000_000_000;
    const now = startedAt + 25_000;
    expect(
      computeFootballElapsedSeconds(
        { elapsed_seconds: 60, is_clock_running: false, clock_started_at: startedAt },
        now
      )
    ).toBe(60);
  });

  it("computes half caps including stoppage minutes and clamps elapsed time", () => {
    expect(getFootballHalfCapSeconds("1ª Parte", 40, 0)).toBe(2400);
    expect(getFootballHalfCapSeconds("Intervalo", 40, 0)).toBe(2400);
    expect(getFootballHalfCapSeconds("1ª Parte", 40, 2)).toBe(2520);
    expect(getFootballHalfCapSeconds("2ª Parte", 40, 3)).toBe(4980);
    expect(getFootballHalfCapSeconds("Fim do Jogo", 40, 0)).toBe(4800);
    expect(getFootballHalfCapSeconds("Prolongamento", 40, 0)).toBeNull();
    expect(getFootballHalfCapSeconds("Prolongamento", 40, 0, 15)).toBe(6600);
    expect(getFootballHalfCapSeconds("Prolongamento", 40, 2, 15)).toBe(6720);
    expect(getFootballHalfCapSeconds("Fim do Jogo", 40, 0, 15)).toBe(6600);

    const startedAt = 1_700_000_000_000;
    const now = startedAt + 300_000;
    expect(
      computeFootballElapsedSeconds(
        { elapsed_seconds: 2300, is_clock_running: true, clock_started_at: startedAt },
        now,
        2400
      )
    ).toBe(2400);
  });
});
