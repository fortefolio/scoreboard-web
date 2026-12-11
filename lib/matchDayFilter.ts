export interface DayFilterableMatch {
  status?: string | null;
  scheduled_at?: string | null;
  created_at?: string | null;
}

export function getLocalDayKey(input?: Date | string | null): string {
  const date = input instanceof Date ? input : new Date(input ?? Date.now());
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDayKey(dayKey: string): Date {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const date = parseDayKey(dayKey);
  date.setDate(date.getDate() + deltaDays);
  return getLocalDayKey(date);
}

export function getDayUtcBounds(dayKey: string): {
  startIso: string;
  endIso: string;
} {
  const [y, m, d] = dayKey.split("-").map(Number);
  const start = new Date(y || 1970, (m || 1) - 1, d || 1, 0, 0, 0, 0);
  const end = new Date(y || 1970, (m || 1) - 1, (d || 1) + 1, 0, 0, 0, 0);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

export function findNearestDayInList(
  sortedDays: string[],
  todayKey: string
): string | null {
  if (sortedDays.length === 0) return null;
  if (sortedDays.includes(todayKey)) return todayKey;
  const past = sortedDays.filter((d) => d < todayKey);
  if (past.length > 0) return past[past.length - 1];
  const future = sortedDays.filter((d) => d > todayKey);
  return future.length > 0 ? future[0] : null;
}

export function findAdjacentDaysInList(
  sortedDays: string[],
  selectedDay: string
): { prevDay: string | null; nextDay: string | null } {
  let prevDay: string | null = null;
  let nextDay: string | null = null;
  for (const d of sortedDays) {
    if (d < selectedDay) prevDay = d;
    else if (d > selectedDay && nextDay === null) nextDay = d;
  }
  return { prevDay, nextDay };
}

export function isMatchLive(status?: string | null): boolean {
  const s = status?.toLowerCase();
  return s === "ongoing" || s === "live";
}

export function getMatchDayKey(match: DayFilterableMatch): string {
  return getLocalDayKey(match.scheduled_at || match.created_at);
}

export function matchBelongsToDay(
  match: DayFilterableMatch,
  selectedDay: string,
  todayKey: string
): boolean {
  if (selectedDay === todayKey && isMatchLive(match.status)) {
    return true;
  }
  return getMatchDayKey(match) === selectedDay;
}

function collectActiveDays(
  matches: DayFilterableMatch[],
  todayKey: string
): string[] {
  const days = new Set<string>();
  for (const m of matches) {
    if (isMatchLive(m.status)) {
      days.add(todayKey);
    }
    const key = getMatchDayKey(m);
    if (key) days.add(key);
  }
  return Array.from(days).sort();
}

export function getActiveDaySet(
  matches: DayFilterableMatch[],
  todayKey: string
): Set<string> {
  return new Set(collectActiveDays(matches, todayKey));
}

export function buildDateStripDays(
  anchorDay: string,
  count: number,
  todayKey: string
): string[] {
  // Position anchorDay near the middle-right when near today so past + upcoming days both appear
  const offsetFromStart = Math.floor(count / 2);
  let startDay = shiftDayKey(anchorDay, -offsetFromStart);

  // If todayKey is within [startDay, startDay + count - 1], keep it cleanly aligned
  const days: string[] = [];
  for (let i = 0; i < count; i++) {
    days.push(shiftDayKey(startDay, i));
  }
  if (!days.includes(todayKey) && anchorDay === todayKey) {
    return Array.from({ length: count }, (_, i) =>
      shiftDayKey(todayKey, i - (count - 2))
    );
  }
  return days;
}

export function formatStripWeekday(
  dayKey: string,
  todayKey: string,
  locale: string
): string {
  if (dayKey === todayKey) return locale === "pt" ? "Hoje" : "Today";
  const date = parseDayKey(dayKey);
  return new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-US", {
    weekday: "short",
  })
    .format(date)
    .replace(".", "")
    .slice(0, 2);
}

export function formatStripDayMonth(dayKey: string): string {
  const date = parseDayKey(dayKey);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}

export function findNearestActiveDay(
  matches: DayFilterableMatch[],
  todayKey: string
): string | null {
  const days = collectActiveDays(matches, todayKey);
  if (days.length === 0) return null;
  if (days.includes(todayKey)) return todayKey;

  const past = days.filter((d) => d < todayKey);
  if (past.length > 0) return past[past.length - 1];

  const future = days.filter((d) => d > todayKey);
  return future.length > 0 ? future[0] : null;
}

export function findAdjacentActiveDays(
  matches: DayFilterableMatch[],
  selectedDay: string,
  todayKey: string
): { prevDay: string | null; nextDay: string | null } {
  const days = collectActiveDays(matches, todayKey);
  let prevDay: string | null = null;
  let nextDay: string | null = null;

  for (const d of days) {
    if (d < selectedDay) {
      prevDay = d;
    } else if (d > selectedDay && nextDay === null) {
      nextDay = d;
    }
  }
  return { prevDay, nextDay };
}

export function formatStepperDayLabel(dayKey: string, locale: string): string {
  const date = parseDayKey(dayKey);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const wd = new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-US", {
    weekday: "short",
  })
    .format(date)
    .replace(".", "")
    .slice(0, 2)
    .toUpperCase();
  return `${dd}/${mm} ${wd}`;
}

export function formatReadableDay(
  dayKey: string,
  todayKey: string,
  locale: string
): string {
  if (dayKey === todayKey) return locale === "pt" ? "Hoje" : "Today";
  if (dayKey === shiftDayKey(todayKey, -1)) {
    return locale === "pt" ? "Ontem" : "Yesterday";
  }
  if (dayKey === shiftDayKey(todayKey, 1)) {
    return locale === "pt" ? "Amanhã" : "Tomorrow";
  }
  const date = parseDayKey(dayKey);
  return new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

export function formatShortDay(
  dayKey: string,
  todayKey: string,
  locale: string
): string {
  if (dayKey === todayKey) return locale === "pt" ? "Hoje" : "Today";
  const date = parseDayKey(dayKey);
  return new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-GB", {
    day: "2-digit",
    month: "short",
  }).format(date);
}

export function sortDailyMatches<T extends DayFilterableMatch>(list: T[]): T[] {
  const getRank = (status?: string | null) => {
    const s = status?.toLowerCase();
    if (s === "ongoing" || s === "live") return 0;
    if (s === "scheduled" || s === "pending" || s === "upcoming") return 1;
    return 2;
  };

  return [...list].sort((a, b) => {
    const rankA = getRank(a.status);
    const rankB = getRank(b.status);
    if (rankA !== rankB) return rankA - rankB;

    const tA = new Date(a.scheduled_at || a.created_at || 0).getTime();
    const tB = new Date(b.scheduled_at || b.created_at || 0).getTime();
    // Upcoming matches chronological (earliest kickoff first); finished newest first
    return rankA === 1 ? tA - tB : tB - tA;
  });
}
