export interface StatRow {
  key: string;
  labelKey: string;
  home: number | string;
  away: number | string;
  homeNum: number;
  awayNum: number;
}

export type StatsSportGroup =
  | "tennis"
  | "volleyball"
  | "racket"
  | "basketball"
  | "football"
  | "ultimate"
  | "other";

export interface MatchStatsResult {
  sportGroup: StatsSportGroup;
  hasData: boolean;
  rows: StatRow[];
}

function getSportGroup(sportType?: string | null): StatsSportGroup {
  const s = (sportType || "").toLowerCase();
  if (s === "tennis" || s === "padel" || s === "beach tennis") return "tennis";
  if (s === "volleyball" || s === "beach volleyball" || s === "footvolley") return "volleyball";
  if (s === "badminton" || s === "table tennis" || s === "pickleball") return "racket";
  if (s === "basketball") return "basketball";
  if (s === "football" || s === "futsal" || s === "handball") return "football";
  if (s === "ultimate frisbee") return "ultimate";
  return "other";
}

function makeRow(key: string, labelKey: string, home: number, away: number): StatRow {
  return {
    key,
    labelKey,
    home,
    away,
    homeNum: home,
    awayNum: away,
  };
}

function asNum(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function countBySide(events: any[], predicate: (ev: any) => boolean): { home: number; away: number } {
  let home = 0;
  let away = 0;
  for (const e of events) {
    const d = e?.event_data || e;
    if (!d || !predicate(d)) continue;
    const side = d.stat_side ?? d.side;
    if (side === "home" || side === 0 || d.scoring_side === 0) home += 1;
    else if (side === "away" || side === 1 || d.scoring_side === 1) away += 1;
  }
  return { home, away };
}

function sumSetsAndCurrentPoints(scores: any): { home: number; away: number } {
  let home = asNum(scores?.current?.home);
  let away = asNum(scores?.current?.away);
  const sets = Array.isArray(scores?.sets)
    ? scores.sets
    : Array.isArray(scores?.set_scores)
    ? scores.set_scores
    : Array.isArray(scores?.volleyball?.sets)
    ? scores.volleyball.sets
    : [];
  for (const s of sets) {
    home += asNum(s?.home ?? s?.team1);
    away += asNum(s?.away ?? s?.team2);
  }
  return { home, away };
}

function countRallyStatTags(scores: any, events: any[]): Record<string, { home: number; away: number }> {
  const counts: Record<string, { home: number; away: number }> = {};
  const add = (tag: string | undefined, side: string | undefined) => {
    if (!tag || (side !== "home" && side !== "away")) return;
    if (!counts[tag]) counts[tag] = { home: 0, away: 0 };
    counts[tag][side] += 1;
  };

  let foundInScores = false;
  const sets = Array.isArray(scores?.sets)
    ? scores.sets
    : Array.isArray(scores?.volleyball?.sets)
    ? scores.volleyball.sets
    : [];
  for (const s of sets) {
    if (!Array.isArray(s?.rallies_history)) continue;
    for (const r of s.rallies_history) {
      const tag = r?.stat_tag || r?.tag;
      if (!tag) continue;
      foundInScores = true;
      const side = r?.side === "home" || r?.winner === 0 || r?.team === "home" ? "home" : r?.side === "away" || r?.winner === 1 || r?.team === "away" ? "away" : undefined;
      add(tag, side);
    }
  }
  const currentRallies = scores?.volleyball?.current_set_rallies;
  if (Array.isArray(currentRallies)) {
    for (const r of currentRallies) {
      const tag = r?.stat_tag || r?.tag;
      if (!tag) continue;
      foundInScores = true;
      const side = r?.side === "home" || r?.winner === 0 || r?.team === "home" ? "home" : r?.side === "away" || r?.winner === 1 || r?.team === "away" ? "away" : undefined;
      add(tag, side);
    }
  }

  if (!foundInScores) {
    for (const e of events) {
      const d = e?.event_data || e;
      if (d?.type !== "stat_tag" || !d?.stat_tag) continue;
      add(d.stat_tag, d.side);
    }
  }

  return counts;
}

export function computeMatchStats(match: any, events: any[] = []): MatchStatsResult {
  const scores = match?.scores || {};
  const sportGroup = getSportGroup(match?.sport_type);
  const safeEvents = Array.isArray(events) ? events : [];
  const rows: StatRow[] = [];

  if (sportGroup === "tennis") {
    const pts = countBySide(safeEvents, (d) => d.type === "point_won");
    const tennisStats = scores?.tennis?.stats;
    const aces = tennisStats?.aces
      ? { home: asNum(tennisStats.aces.home), away: asNum(tennisStats.aces.away) }
      : countBySide(safeEvents, (d) => d.stat === "ace");
    const doubleFaults = tennisStats?.double_faults
      ? { home: asNum(tennisStats.double_faults.home), away: asNum(tennisStats.double_faults.away) }
      : countBySide(safeEvents, (d) => d.stat === "double_fault");

    const detailed = scores?.tennis?.detailed_stats;
    const getDetailed = (key: string) => {
      if (detailed?.home || detailed?.away) {
        return {
          home: asNum(detailed?.home?.[key]),
          away: asNum(detailed?.away?.[key]),
        };
      }
      return countBySide(safeEvents, (d) => d.type === "stat_tag" && d.stat_tag === key);
    };

    const winners = getDetailed("Winner");
    const unforcedErrors = getDetailed("Unforced Error");

    if (pts.home + pts.away > 0) rows.push(makeRow("points_won", "pointsWon", pts.home, pts.away));
    rows.push(makeRow("aces", "aces", aces.home, aces.away));
    rows.push(makeRow("double_faults", "doubleFaults", doubleFaults.home, doubleFaults.away));
    rows.push(makeRow("winners", "winners", winners.home, winners.away));
    rows.push(makeRow("unforced_errors", "unforcedErrors", unforcedErrors.home, unforcedErrors.away));

    const hasData = rows.some((r) => r.homeNum > 0 || r.awayNum > 0);
    return { sportGroup, hasData, rows };
  }

  if (sportGroup === "volleyball" || sportGroup === "racket") {
    const totalPts = sumSetsAndCurrentPoints(scores);
    rows.push(makeRow("points_won", "pointsWon", totalPts.home, totalPts.away));

    const tags = countRallyStatTags(scores, safeEvents);
    if (sportGroup === "volleyball") {
      const spikes = tags["Spike"] || { home: 0, away: 0 };
      const blocks = tags["Block"] || { home: 0, away: 0 };
      const aces = tags["Ace"] || { home: 0, away: 0 };
      const oppErr = tags["Opp. Error"] || { home: 0, away: 0 };
      rows.push(makeRow("spikes", "spikes", spikes.home, spikes.away));
      rows.push(makeRow("blocks", "blocks", blocks.home, blocks.away));
      rows.push(makeRow("aces", "aces", aces.home, aces.away));
      rows.push(makeRow("opp_errors", "oppErrors", oppErr.home, oppErr.away));
    } else {
      const winners = tags["Winner"] || { home: 0, away: 0 };
      const aces = tags["Ace"] || { home: 0, away: 0 };
      const forced = tags["Forced Error"] || { home: 0, away: 0 };
      const unforced = tags["Unforced Error"] || { home: 0, away: 0 };
      rows.push(makeRow("winners", "winners", winners.home, winners.away));
      rows.push(makeRow("aces", "aces", aces.home, aces.away));
      rows.push(makeRow("forced_errors", "forcedErrors", forced.home, forced.away));
      rows.push(makeRow("unforced_errors", "unforcedErrors", unforced.home, unforced.away));
    }

    const setSubs = scores?.volleyball?.set_subs;
    if (setSubs && typeof setSubs === "object") {
      let subHome = 0;
      let subAway = 0;
      for (const s of Object.values(setSubs) as any[]) {
        subHome += Array.isArray(s?.home) ? s.home.length : 0;
        subAway += Array.isArray(s?.away) ? s.away.length : 0;
      }
      if (subHome + subAway > 0) {
        rows.push(makeRow("substitutions", "substitutions", subHome, subAway));
      }
    }

    const hasData = rows.some((r) => r.homeNum > 0 || r.awayNum > 0);
    return { sportGroup, hasData, rows };
  }

  if (sportGroup === "basketball") {
    const homeScore = asNum(scores?.current?.home);
    const awayScore = asNum(scores?.current?.away);
    rows.push(makeRow("points", "totalPoints", homeScore, awayScore));

    const isScoreEv = (d: any) => d.type === "point_scored" || d.type === "score";
    const ft = countBySide(safeEvents, (d) => isScoreEv(d) && d.points === 1);
    const fg2 = countBySide(safeEvents, (d) => isScoreEv(d) && d.points === 2);
    const fg3 = countBySide(safeEvents, (d) => isScoreEv(d) && d.points === 3);
    const fouls = scores?.basketball?.fouls
      ? { home: asNum(scores.basketball.fouls.home), away: asNum(scores.basketball.fouls.away) }
      : countBySide(safeEvents, (d) => d.type === "foul");
    const timeouts = countBySide(safeEvents, (d) => d.type === "timeout");

    rows.push(makeRow("ft", "freeThrows", ft.home, ft.away));
    rows.push(makeRow("fg2", "twoPointers", fg2.home, fg2.away));
    rows.push(makeRow("fg3", "threePointers", fg3.home, fg3.away));
    rows.push(makeRow("fouls", "fouls", fouls.home, fouls.away));
    if (timeouts.home + timeouts.away > 0) {
      rows.push(makeRow("timeouts", "timeouts", timeouts.home, timeouts.away));
    }

    const hasData = rows.some((r) => r.homeNum > 0 || r.awayNum > 0);
    return { sportGroup, hasData, rows };
  }

  if (sportGroup === "football") {
    const fb = scores?.football || {};
    const homeGoals = asNum(scores?.current?.home);
    const awayGoals = asNum(scores?.current?.away);
    const yc = fb.yellow_cards
      ? { home: asNum(fb.yellow_cards.home), away: asNum(fb.yellow_cards.away) }
      : countBySide(safeEvents, (d) => d.type === "yellow_card");
    const rc = fb.red_cards
      ? { home: asNum(fb.red_cards.home), away: asNum(fb.red_cards.away) }
      : countBySide(safeEvents, (d) => d.type === "red_card");
    const corners = fb.corners
      ? { home: asNum(fb.corners.home), away: asNum(fb.corners.away) }
      : countBySide(safeEvents, (d) => d.type === "corner");
    const fouls = fb.fouls
      ? { home: asNum(fb.fouls.home), away: asNum(fb.fouls.away) }
      : countBySide(safeEvents, (d) => d.type === "foul");
    const subs = countBySide(safeEvents, (d) => d.type === "substitution");

    rows.push(makeRow("goals", "goals", homeGoals, awayGoals));
    rows.push(makeRow("yellow_cards", "yellowCards", yc.home, yc.away));
    rows.push(makeRow("red_cards", "redCards", rc.home, rc.away));
    rows.push(makeRow("corners", "corners", corners.home, corners.away));
    rows.push(makeRow("fouls", "fouls", fouls.home, fouls.away));
    if (subs.home + subs.away > 0) {
      rows.push(makeRow("substitutions", "substitutions", subs.home, subs.away));
    }

    const hasData = rows.some((r) => r.homeNum > 0 || r.awayNum > 0);
    return { sportGroup, hasData, rows };
  }

  if (sportGroup === "ultimate") {
    const homeGoals = asNum(scores?.current?.home);
    const awayGoals = asNum(scores?.current?.away);
    const turnovers = scores?.ultimate?.turnovers
      ? { home: asNum(scores.ultimate.turnovers.home), away: asNum(scores.ultimate.turnovers.away) }
      : countBySide(safeEvents, (d) => d.type === "turnover");
    const breaks = countBySide(safeEvents, (d) => d.type === "break");
    const subs = countBySide(safeEvents, (d) => d.type === "substitution");

    rows.push(makeRow("goals", "goals", homeGoals, awayGoals));
    rows.push(makeRow("turnovers", "turnovers", turnovers.home, turnovers.away));
    if (breaks.home + breaks.away > 0) {
      rows.push(makeRow("breaks", "breaks", breaks.home, breaks.away));
    }
    if (subs.home + subs.away > 0) {
      rows.push(makeRow("substitutions", "substitutions", subs.home, subs.away));
    }

    const hasData = rows.some((r) => r.homeNum > 0 || r.awayNum > 0);
    return { sportGroup, hasData, rows };
  }

  return { sportGroup, hasData: false, rows: [] };
}

export interface PlayerStatEntry {
  name: string;
  side: "home" | "away";
  points: number;
  assists: number;
  yellowCards: number;
  redCards: number;
}

export function computePlayerStats(match: any, events: any[] = []): PlayerStatEntry[] {
  const safeEvents = Array.isArray(events) ? events : [];
  const map = new Map<string, PlayerStatEntry>();
  const sportGroup = getSportGroup(match?.sport_type);

  const getOrCreate = (rawName: string, side: "home" | "away"): PlayerStatEntry | null => {
    const name = rawName.trim();
    if (!name) return null;
    const key = `${side}::${name.toLowerCase()}`;
    let entry = map.get(key);
    if (!entry) {
      entry = { name, side, points: 0, assists: 0, yellowCards: 0, redCards: 0 };
      map.set(key, entry);
    }
    return entry;
  };

  for (const e of safeEvents) {
    const d = e?.event_data || e;
    if (!d) continue;
    const sideRaw = d.stat_side ?? d.side;
    const side: "home" | "away" | null =
      sideRaw === "home" || sideRaw === 0 ? "home" : sideRaw === "away" || sideRaw === 1 ? "away" : null;
    if (!side) continue;

    if (typeof d.scorer_name === "string" && d.scorer_name.trim()) {
      const entry = getOrCreate(d.scorer_name, side);
      if (entry) {
        const pts = sportGroup === "basketball" ? asNum(d.points) || 1 : 1;
        entry.points += pts;
      }
    }
    if (typeof d.assist_name === "string" && d.assist_name.trim()) {
      const entry = getOrCreate(d.assist_name, side);
      if (entry) entry.assists += 1;
    }
    if (typeof d.player_name === "string" && d.player_name.trim()) {
      if (d.type === "yellow_card") {
        const entry = getOrCreate(d.player_name, side);
        if (entry) entry.yellowCards += 1;
      } else if (d.type === "red_card") {
        const entry = getOrCreate(d.player_name, side);
        if (entry) entry.redCards += 1;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.assists !== a.assists) return b.assists - a.assists;
    if (b.redCards !== a.redCards) return b.redCards - a.redCards;
    if (b.yellowCards !== a.yellowCards) return b.yellowCards - a.yellowCards;
    return a.name.localeCompare(b.name);
  });
}
