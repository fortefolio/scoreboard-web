export type FootballTieBreaker =
  | "none"
  | "extra_time"
  | "penalties"
  | "extra_time_and_penalties";

export interface FootballClockState {
  elapsed_seconds?: number | null;
  is_clock_running?: boolean | null;
  clock_started_at?: number | null;
  period?: string | null;
  stoppage_minutes?: number | null;
  went_to_extra_time?: boolean | null;
  penalties?: { home: number; away: number } | null;
}

/**
 * Returns the maximum elapsed seconds for the active Football half
 * (`1ª Parte` = 1x half, `2ª Parte` = 2x half, `Prolongamento` = 2x half + 2x extra time half, plus stoppage minutes).
 * When `extraTimeHalfMinutes` > 0 is passed for `Penáltis` / `Fim do Jogo`, it includes the extra time duration.
 * Returns `null` for `Prolongamento` when no `extraTimeHalfMinutes` is configured.
 */
export function getFootballHalfCapSeconds(
  period: string | number | null | undefined,
  halfMinutes: number = 45,
  stoppageMinutes: number = 0,
  extraTimeHalfMinutes: number = 0
): number | null {
  const safeHalf = halfMinutes > 0 ? halfMinutes : 45;
  const safeStoppage = stoppageMinutes > 0 ? stoppageMinutes : 0;
  const safeExtra = extraTimeHalfMinutes > 0 ? extraTimeHalfMinutes : 0;
  const p = period != null ? String(period) : "";
  if (p === "1ª Parte" || p === "1st Half" || p === "Intervalo" || p === "1") {
    return (safeHalf + safeStoppage) * 60;
  }
  if (p === "2ª Parte" || p === "2nd Half" || p === "2") {
    return (safeHalf * 2 + safeStoppage) * 60;
  }
  if (p === "Prolongamento" || p === "Extra Time") {
    return safeExtra > 0 ? (safeHalf * 2 + safeExtra * 2 + safeStoppage) * 60 : null;
  }
  if (
    p === "Penáltis" ||
    p === "Penalties" ||
    p === "Fim do Jogo" ||
    p === "Fim"
  ) {
    return (safeHalf * 2 + safeExtra * 2 + safeStoppage) * 60;
  }
  return null;
}

/**
 * Computes the current elapsed seconds for a Football match from persisted
 * `elapsed_seconds` plus any live time since `clock_started_at`, clamped to `maxSeconds` if provided.
 */
export function computeFootballElapsedSeconds(
  fb: FootballClockState | null | undefined,
  nowMs: number = Date.now(),
  maxSeconds?: number | null
): number {
  if (!fb) return 0;
  const baseElapsed = typeof fb.elapsed_seconds === "number" ? fb.elapsed_seconds : 0;
  let total = baseElapsed;
  if (fb.is_clock_running && typeof fb.clock_started_at === "number") {
    const extra = Math.max(0, Math.floor((nowMs - fb.clock_started_at) / 1000));
    total = baseElapsed + extra;
  }
  if (typeof maxSeconds === "number" && maxSeconds > 0) {
    return Math.min(total, maxSeconds);
  }
  return total;
}

export function formatFootballClock(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}
