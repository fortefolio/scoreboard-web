import { describe, expect, it } from "vitest";
import {
  detectTournamentConflicts,
  findMatchScheduleConflicts,
  type SchedulableMatch,
} from "./scheduleConflicts";

describe("Tournament schedule conflict detection", () => {
  const baseMatches: SchedulableMatch[] = [
    {
      id: "m1",
      status: "scheduled",
      court: "Court 1",
      scheduled_at: "2026-12-20T10:00:00Z",
      umpire_id: "u1",
      participants: [{ name: "Team A" }, { name: "Team B" }],
    },
    {
      id: "m2",
      status: "scheduled",
      court: "court 1 ",
      scheduled_at: "2026-12-20T10:30:00Z",
      umpire_id: "u2",
      participants: [{ name: "Team C" }, { name: "Team D" }],
    },
    {
      id: "m3",
      status: "ongoing",
      court: "Court 2",
      scheduled_at: "2026-12-20T10:15:00Z",
      umpire_id: "u1",
      participants: [{ name: "Team E" }, { name: "Team F" }],
    },
    {
      id: "m4",
      status: "completed",
      court: "Court 1",
      scheduled_at: "2026-12-20T10:00:00Z",
      umpire_id: "u1",
      participants: [{ name: "Done A" }, { name: "Done B" }],
    },
    {
      id: "m5",
      status: "scheduled",
      court: "Court 1",
      scheduled_at: "2026-12-20T10:45:00Z",
      umpire_id: "u1",
      participants: [{ name: "Later A" }, { name: "Later B" }],
    },
  ];

  it("detects court and umpire overlaps within the 45-minute window and ignores completed/non-overlapping matches", () => {
    const conflicts = findMatchScheduleConflicts(baseMatches[0], baseMatches);
    expect(conflicts).toEqual([
      {
        type: "court",
        matchId: "m1",
        otherMatchId: "m2",
        otherMatchLabel: "Team C vs Team D",
        scheduledAt: "2026-12-20T10:30:00Z",
        court: "Court 1",
      },
      {
        type: "umpire",
        matchId: "m1",
        otherMatchId: "m3",
        otherMatchLabel: "Team E vs Team F",
        scheduledAt: "2026-12-20T10:15:00Z",
        court: "Court 2",
      },
    ]);
  });

  it("deduplicates symmetric pairs in detectTournamentConflicts", () => {
    const summary = detectTournamentConflicts(baseMatches.slice(0, 4));
    expect(summary).toHaveLength(2);
    expect(summary.map((s) => s.type).sort()).toEqual(["court", "umpire"]);
  });

  it("returns empty when target has no scheduled_at or is completed", () => {
    expect(findMatchScheduleConflicts(baseMatches[3], baseMatches)).toEqual([]);
    expect(
      findMatchScheduleConflicts(
        { id: "m6", status: "scheduled", court: "Court 1", scheduled_at: null },
        baseMatches
      )
    ).toEqual([]);
  });
});
