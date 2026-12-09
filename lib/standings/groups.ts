import { countSetsWon, extractSetsData, type SetsData } from "@/lib/scoring/sets";
import { isGoalBasedSport } from "@/lib/sports";

export interface GroupMatch {
  group_label: string | null;
  sport_type?: string | null;
  status: string;
  participants: ({ name: string } | null | undefined)[];
  scores: { sets?: SetsData; walkover?: boolean; winner_index?: number; [key: string]: any } | null;
}

export interface Standing {
  group_label: string;
  team_name: string;
  played: number;
  wins: number;
  draws?: number;
  losses: number;
  points?: number;
  total_sets_won: number;
  total_sets_lost: number;
  points_for?: number;
  points_against?: number;
  point_diff: number;
}

function getPointsMatchScore(scores: Record<string, any>, idx: 0 | 1): number {
  const side = idx === 0 ? "home" : "away";
  return Number(
    scores?.current?.[side] ??
      scores?.football?.goals?.[idx] ??
      scores?.goals?.[idx] ??
      scores?.basketball?.total_points?.[idx] ??
      scores?.final_sets?.[idx] ??
      0
  );
}

export function calculateStandings(matches: GroupMatch[]): Standing[] {
  const standings: Record<string, Standing> = {};

  for (const match of matches) {
    const groupLabel = match.group_label;
    if (!groupLabel) continue;

    const isGoalSport = isGoalBasedSport(match.sport_type);
    const isPointsSport = isGoalSport || match.sport_type === "Basketball";
    const winPoints = isGoalSport ? 3 : 2;

    match.participants.forEach((participant, idx) => {
      const name = participant?.name;
      if (!name) return;

      const key = `${groupLabel}-${name}`;
      if (!standings[key]) {
        standings[key] = {
          group_label: groupLabel,
          team_name: name,
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          points: 0,
          total_sets_won: 0,
          total_sets_lost: 0,
          points_for: 0,
          points_against: 0,
          point_diff: 0,
        };
      }

      if (match.status !== "completed" || !match.scores) return;

      const row = standings[key];
      row.played++;

      if (match.scores.walkover) {
        if (match.scores.winner_index === idx) {
          row.wins++;
          row.points = (row.points ?? 0) + winPoints;
        } else {
          row.losses++;
        }
        return;
      }

      if (isPointsSport) {
        const own = getPointsMatchScore(match.scores, idx as 0 | 1);
        const opp = getPointsMatchScore(match.scores, (idx === 0 ? 1 : 0) as 0 | 1);

        if (own > opp) {
          row.wins++;
          row.points = (row.points ?? 0) + winPoints;
        } else if (own === opp) {
          row.draws = (row.draws ?? 0) + 1;
          row.points = (row.points ?? 0) + 1;
        } else {
          row.losses++;
        }

        row.points_for = (row.points_for ?? 0) + own;
        row.points_against = (row.points_against ?? 0) + opp;
        row.point_diff = row.points_for - row.points_against;
        return;
      }

      const rawSets =
        Array.isArray(match.scores.sets) && typeof match.scores.sets[0] === "number"
          ? match.scores.sets
          : extractSetsData(match.scores);
      const own = countSetsWon(rawSets, idx as 0 | 1);
      const opp = countSetsWon(rawSets, (idx === 0 ? 1 : 0) as 0 | 1);

      if (own > opp) {
        row.wins++;
        row.points = (row.points ?? 0) + 2;
      } else {
        row.losses++;
      }
      row.total_sets_won += own;
      row.total_sets_lost += opp;
      row.point_diff = row.total_sets_won - row.total_sets_lost;
    });
  }

  return Object.values(standings);
}
