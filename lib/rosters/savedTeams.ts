export interface SavedRosterPlayer {
  name: string;
  number?: string;
  position?: string;
}

export interface SavedTeam {
  id: string;
  owner_id: string;
  name: string;
  sport_type?: string | null;
  players: SavedRosterPlayer[];
  created_at?: string;
  updated_at?: string;
}

/**
 * Parses lines like "10, João Neves", "10 - João Neves", or "João Neves"
 * into normalized SavedRosterPlayer entries.
 */
export function parseSavedTeamPlayersText(raw: string): SavedRosterPlayer[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const result: SavedRosterPlayer[] = [];
  for (const line of lines) {
    const sepMatch = line.match(/^(\d{1,3})\s*[,;\-\t]\s*(.+)$/);
    if (sepMatch) {
      const num = sepMatch[1].trim();
      const name = sepMatch[2].trim();
      if (name) {
        result.push({ name, number: num });
      }
      continue;
    }
    result.push({ name: line });
  }
  return result;
}

export function formatSavedTeamPlayersText(players: SavedRosterPlayer[]): string {
  return players
    .map((p) => (p.number ? `${p.number}, ${p.name}` : p.name))
    .join("\n");
}

export function buildMatchParticipantFromSavedTeam(
  fallbackName: string,
  savedTeam?: SavedTeam | null
): { name: string; roster?: SavedRosterPlayer[] } {
  const name = (savedTeam?.name || fallbackName).trim();
  if (savedTeam && Array.isArray(savedTeam.players) && savedTeam.players.length > 0) {
    return { name, roster: savedTeam.players };
  }
  return { name };
}
