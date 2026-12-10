export interface AmericanoParticipant {
  id?: string;
  name: string;
}

export interface IndividualStanding {
  key: string;
  id?: string;
  name: string;
  points: number;
  pointsAgainst: number;
  diff: number;
  played: number;
  wins: number;
}

/**
 * Computes individual player standings from Americano / Mexicano matches.
 */
export function computeIndividualStandings(
  players: AmericanoParticipant[],
  matches: any[]
): IndividualStanding[] {
  const map = new Map<string, IndividualStanding>();

  const ensure = (name: string, id?: string): IndividualStanding => {
    const key = id || name.trim().toLowerCase();
    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        id,
        name: name.trim(),
        points: 0,
        pointsAgainst: 0,
        diff: 0,
        played: 0,
        wins: 0,
      };
      map.set(key, entry);
    }
    return entry;
  };

  players.forEach((p) => ensure(p.name, p.id));

  for (const m of matches) {
    if (m.status !== "completed") continue;
    const homePts = Number(m.scores?.current?.home ?? 0);
    const awayPts = Number(m.scores?.current?.away ?? 0);
    const homeWon = homePts > awayPts;
    const awayWon = awayPts > homePts;

    const p0 = m.participants?.[0];
    const p1 = m.participants?.[1];

    const homePlayers: string[] = Array.isArray(p0?.players)
      ? p0.players
      : String(p0?.name || "")
          .split("/")
          .map((s) => s.trim())
          .filter(Boolean);
    const homeIds: (string | undefined)[] = Array.isArray(p0?.player_ids) ? p0.player_ids : [];

    const awayPlayers: string[] = Array.isArray(p1?.players)
      ? p1.players
      : String(p1?.name || "")
          .split("/")
          .map((s) => s.trim())
          .filter(Boolean);
    const awayIds: (string | undefined)[] = Array.isArray(p1?.player_ids) ? p1.player_ids : [];

    homePlayers.forEach((name, idx) => {
      const st = ensure(name, homeIds[idx]);
      st.points += homePts;
      st.pointsAgainst += awayPts;
      st.diff = st.points - st.pointsAgainst;
      st.played += 1;
      if (homeWon) st.wins += 1;
    });

    awayPlayers.forEach((name, idx) => {
      const st = ensure(name, awayIds[idx]);
      st.points += awayPts;
      st.pointsAgainst += homePts;
      st.diff = st.points - st.pointsAgainst;
      st.played += 1;
      if (awayWon) st.wins += 1;
    });
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.name.localeCompare(b.name);
  });
}
