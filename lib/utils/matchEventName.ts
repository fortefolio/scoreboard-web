export interface MatchEventNameSource {
  tournaments?: { name?: string | null } | { name?: string | null }[] | null;
  settings?: { event_name?: string | null } | null;
}

/**
 * Returns the linked tournament name if present, otherwise the match's standalone `settings.event_name`.
 */
export function getMatchEventName(match: MatchEventNameSource | null | undefined): string | null {
  if (!match) return null;
  const tournament = Array.isArray(match.tournaments) ? match.tournaments[0] : match.tournaments;
  const tournamentName = tournament?.name?.trim();
  if (tournamentName) return tournamentName;
  const customEvent = match.settings?.event_name?.trim();
  return customEvent || null;
}
