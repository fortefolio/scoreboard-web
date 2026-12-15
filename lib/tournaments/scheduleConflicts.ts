export interface SchedulableMatch {
  id: string;
  status?: string | null;
  court?: string | null;
  scheduled_at?: string | null;
  umpire_id?: string | null;
  participants?: Array<{ name?: string | null }> | null;
}

export interface ScheduleConflict {
  type: "court" | "umpire";
  matchId: string;
  otherMatchId: string;
  otherMatchLabel: string;
  scheduledAt: string;
  court?: string | null;
}

const ACTIVE_STATUSES = new Set(["scheduled", "pending", "ongoing"]);

function getMatchLabel(m: SchedulableMatch): string {
  const p0 = m.participants?.[0]?.name?.trim() || "TBD";
  const p1 = m.participants?.[1]?.name?.trim() || "TBD";
  return `${p0} vs ${p1}`;
}

function isActiveStatus(status?: string | null): boolean {
  if (!status) return false;
  return ACTIVE_STATUSES.has(status.toLowerCase());
}

export function findMatchScheduleConflicts(
  target: SchedulableMatch,
  siblings: SchedulableMatch[],
  windowMinutes = 45
): ScheduleConflict[] {
  if (!isActiveStatus(target.status) || !target.scheduled_at) return [];
  const targetMs = new Date(target.scheduled_at).getTime();
  if (!Number.isFinite(targetMs)) return [];

  const targetCourt = target.court?.trim().toLowerCase() || "";
  const targetUmpire = target.umpire_id?.trim() || "";
  if (!targetCourt && !targetUmpire) return [];

  const windowMs = windowMinutes * 60_000;
  const conflicts: ScheduleConflict[] = [];

  for (const other of siblings) {
    if (other.id === target.id) continue;
    if (!isActiveStatus(other.status) || !other.scheduled_at) continue;

    const otherMs = new Date(other.scheduled_at).getTime();
    if (!Number.isFinite(otherMs)) continue;
    if (Math.abs(targetMs - otherMs) >= windowMs) continue;

    const otherCourt = other.court?.trim().toLowerCase() || "";
    if (targetCourt && otherCourt && targetCourt === otherCourt) {
      conflicts.push({
        type: "court",
        matchId: target.id,
        otherMatchId: other.id,
        otherMatchLabel: getMatchLabel(other),
        scheduledAt: other.scheduled_at,
        court: target.court?.trim() || other.court?.trim(),
      });
    }

    const otherUmpire = other.umpire_id?.trim() || "";
    if (targetUmpire && otherUmpire && targetUmpire === otherUmpire) {
      conflicts.push({
        type: "umpire",
        matchId: target.id,
        otherMatchId: other.id,
        otherMatchLabel: getMatchLabel(other),
        scheduledAt: other.scheduled_at,
        court: other.court?.trim() || target.court?.trim() || null,
      });
    }
  }

  return conflicts;
}

export function detectTournamentConflicts(
  matches: SchedulableMatch[],
  windowMinutes = 45
): Array<{
  type: "court" | "umpire";
  matchAId: string;
  matchBId: string;
  labelA: string;
  labelB: string;
  scheduledAt: string;
  court?: string | null;
}> {
  const seenPairs = new Set<string>();
  const summary: Array<{
    type: "court" | "umpire";
    matchAId: string;
    matchBId: string;
    labelA: string;
    labelB: string;
    scheduledAt: string;
    court?: string | null;
  }> = [];

  for (const m of matches) {
    const conflicts = findMatchScheduleConflicts(m, matches, windowMinutes);
    for (const c of conflicts) {
      const [id1, id2] = m.id < c.otherMatchId ? [m.id, c.otherMatchId] : [c.otherMatchId, m.id];
      const key = `${c.type}:${id1}:${id2}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);

      summary.push({
        type: c.type,
        matchAId: m.id,
        matchBId: c.otherMatchId,
        labelA: getMatchLabel(m),
        labelB: c.otherMatchLabel,
        scheduledAt: m.scheduled_at || c.scheduledAt,
        court: c.court,
      });
    }
  }

  return summary;
}
