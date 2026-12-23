export interface RosterPlayer {
  id: string;
  name: string;
  number?: number;
  role?: "starter" | "sub";
}

const TEAM_ROSTER_SPORTS = new Set([
  "football",
  "futsal",
  "ultimate frisbee",
  "ultimate_frisbee",
  "basketball",
  "volleyball",
]);

export function isTeamRosterSport(sport?: string | null): boolean {
  if (!sport) return false;
  return TEAM_ROSTER_SPORTS.has(sport.trim().toLowerCase());
}

export function supportsAssists(sport?: string | null): boolean {
  if (!sport) return false;
  const s = sport.trim().toLowerCase();
  return (
    s === "football" ||
    s === "futsal" ||
    s === "ultimate frisbee" ||
    s === "ultimate_frisbee" ||
    s === "basketball"
  );
}

export function supportsSubstitutions(sport?: string | null): boolean {
  return isTeamRosterSport(sport);
}

/**
 * Extracts normalized (lowercase) player names that entered the match as substitutes.
 */
export function extractEnteredSubNames(
  events: any[] | null | undefined,
  side: "home" | "away"
): Set<string> {
  const entered = new Set<string>();
  for (const ev of events || []) {
    const d = ev?.event_data;
    if (d?.type !== "substitution") continue;
    if (d.side && d.side !== side) continue;
    const playerIn = typeof d.player_in === "string" ? d.player_in.trim().toLowerCase() : "";
    if (playerIn) entered.add(playerIn);
  }
  return entered;
}

/**
 * Returns players eligible for goal/assist attribution:
 * starters plus substitutes who have actually entered the game.
 * If no roles are assigned on the roster, returns the full roster.
 */
export function getEligibleScorerPlayers(
  roster: RosterPlayer[],
  enteredSubNames?: Iterable<string>
): RosterPlayer[] {
  if (!Array.isArray(roster) || roster.length === 0) return [];
  const hasRoles = roster.some((p) => p.role === "starter" || p.role === "sub");
  if (!hasRoles) return roster;
  const entered = new Set(
    Array.from(enteredSubNames || [], (n) => n.trim().toLowerCase()).filter(Boolean)
  );
  const eligible = roster.filter(
    (p) =>
      p.role === "starter" ||
      !p.role ||
      (p.role === "sub" && entered.has(p.name.trim().toLowerCase()))
  );
  // If every player was tagged as a sub and none have entered yet, fall back to full roster
  return eligible.length > 0 ? eligible : roster;
}

export function getDefaultMaxSubstitutions(sport?: string | null): number | null {
  if (!sport) return null;
  const s = sport.trim().toLowerCase();
  if (s === "football") return 5;
  if (s === "volleyball") return 6;
  return null;
}

export interface SetSubstitutionEntry {
  player_out: string;
  player_in: string;
}

export interface VolleyballSetConstraints {
  lockedPlayers: Set<string>;
  mustReplaceWith: Map<string, string>;
}

/**
 * FIVB Volleyball set-level substitution rules:
 * - If starter A is replaced by B (A -> B), B may only be replaced back by A (B -> A) in that set.
 * - Once A returns for B, neither A nor B may participate in another substitution in that set.
 */
export function getVolleyballSetConstraints(
  subsInSet: SetSubstitutionEntry[]
): VolleyballSetConstraints {
  const lockedPlayers = new Set<string>();
  const mustReplaceWith = new Map<string, string>();
  const displayNames = new Map<string, string>();

  for (const sub of subsInSet || []) {
    const outName = (sub.player_out || "").trim();
    const inName = (sub.player_in || "").trim();
    if (!outName || !inName) continue;
    const outKey = outName.toLowerCase();
    const inKey = inName.toLowerCase();
    displayNames.set(outKey, outName);
    displayNames.set(inKey, inName);

    const pairedOriginal = mustReplaceWith.get(outKey);
    if (pairedOriginal && pairedOriginal.toLowerCase() === inKey) {
      // Completing return swap B -> A: lock both A and B for the rest of this set
      mustReplaceWith.delete(outKey);
      lockedPlayers.add(outKey);
      lockedPlayers.add(inKey);
    } else {
      // Opening swap A -> B: B can only be replaced back by A
      mustReplaceWith.set(inKey, displayNames.get(outKey) || outName);
    }
  }

  return { lockedPlayers, mustReplaceWith };
}

export function sanitizePlayerName(raw: string): string {
  return raw
    .replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g, "") // strip accidental emails (PII)
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50);
}

const CSV_HEADER_TOKENS = new Set([
  "#",
  "no",
  "nr",
  "num",
  "number",
  "numero",
  "número",
  "jersey",
  "camisola",
  "name",
  "nome",
  "player",
  "jogador",
  "atleta",
  "role",
  "estatuto",
  "status",
  "tipo",
]);

function splitCsvLine(line: string): string[] | null {
  const delimiter = line.includes("\t")
    ? "\t"
    : line.includes(";")
    ? ";"
    : line.includes(",")
    ? ","
    : null;
  if (!delimiter) return null;

  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells.filter((c) => c.length > 0);
}

function parseJerseyToken(token: string): number | undefined {
  const match = token.trim().match(/^#?(\d{1,2})$/);
  if (!match) return undefined;
  const num = parseInt(match[1], 10);
  return num >= 0 && num <= 99 ? num : undefined;
}

const SUB_SECTION_RE = /^(?:subs?|substitutes?|bench|suplentes?|reservas?)\s*:?\s*$/i;
const STARTER_SECTION_RE = /^(?:starters?|starting\s*(?:xi|11|5)?|titulares?)\s*:?\s*$/i;
const INLINE_SUB_RE = /(?:\s*[\(\[]\s*(?:sub|suplente|bench)\s*[\)\]]\s*)$/i;
const INLINE_STARTER_RE = /(?:\s*[\(\[]\s*(?:starter|titular)\s*[\)\]]\s*)$/i;

function parseRoleToken(token?: string): "starter" | "sub" | undefined {
  if (!token) return undefined;
  const clean = token.trim().toLowerCase();
  if (/^(?:sub|subs|substitute|substitutes|bench|suplente|suplentes|s)$/.test(clean)) {
    return "sub";
  }
  if (/^(?:starter|starters|titular|titulares|xi|t)$/.test(clean)) {
    return "starter";
  }
  return undefined;
}

/**
 * Parses bulk-pasted player lines or CSV/TSV rows (e.g. "10 João Silva",
 * "10,João Silva", "João Silva;10", Google Sheets tab-separated paste)
 * into a deduplicated, PII-scrubbed roster capped at `maxPlayers` (default 30).
 * Supports optional "Starters:" / "Substitutes:" sections, "(sub)" suffix, or 3rd CSV role column.
 */
export function parseBulkRosterText(
  rawText: string,
  maxPlayers = 30
): RosterPlayer[] {
  if (!rawText || typeof rawText !== "string") return [];

  const cleanedText = rawText.replace(/^\uFEFF/, "");
  const lines = cleanedText.split(/\r?\n/);
  const seen = new Set<string>();
  const players: RosterPlayer[] = [];
  let currentSectionRole: "starter" | "sub" | undefined;

  for (const line of lines) {
    if (players.length >= maxPlayers) break;
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (STARTER_SECTION_RE.test(trimmed)) {
      currentSectionRole = "starter";
      continue;
    }
    if (SUB_SECTION_RE.test(trimmed)) {
      currentSectionRole = "sub";
      continue;
    }

    let number: number | undefined;
    let rawName = trimmed;
    let role: "starter" | "sub" | undefined = currentSectionRole;

    const cells = splitCsvLine(trimmed);
    if (cells && cells.length >= 2) {
      const isHeader = cells.every((c) => CSV_HEADER_TOKENS.has(c.toLowerCase()));
      if (isHeader) continue;

      const firstNum = parseJerseyToken(cells[0]);
      const secondNum = parseJerseyToken(cells[1]);
      if (firstNum !== undefined) {
        number = firstNum;
        rawName = cells[1];
      } else if (secondNum !== undefined) {
        number = secondNum;
        rawName = cells[0];
      } else {
        rawName = cells[0];
      }

      if (cells[2]) {
        role = parseRoleToken(cells[2]) ?? role;
      }
    } else {
      const rawSingle = cells && cells.length === 1 ? cells[0] : trimmed;
      const single =
        rawSingle.startsWith('"') && rawSingle.endsWith('"') && rawSingle.length >= 2
          ? rawSingle.slice(1, -1).replace(/""/g, '"').trim()
          : rawSingle;
      if (CSV_HEADER_TOKENS.has(single.toLowerCase())) continue;

      let working = single;
      if (INLINE_SUB_RE.test(working)) {
        role = "sub";
        working = working.replace(INLINE_SUB_RE, "").trim();
      } else if (INLINE_STARTER_RE.test(working)) {
        role = "starter";
        working = working.replace(INLINE_STARTER_RE, "").trim();
      }

      // Match optional leading jersey number: "#10 Name", "10 - Name", "10, Name", "10 Name"
      const match = working.match(/^#?(\d{1,2})\s*(?:[-–,.:]\s*|\s+)(.+)$/);
      if (match) {
        const parsedNum = parseInt(match[1], 10);
        if (parsedNum >= 0 && parsedNum <= 99) {
          number = parsedNum;
          rawName = match[2];
        }
      } else {
        rawName = working;
      }
    }

    if (INLINE_SUB_RE.test(rawName)) {
      role = "sub";
      rawName = rawName.replace(INLINE_SUB_RE, "").trim();
    } else if (INLINE_STARTER_RE.test(rawName)) {
      role = "starter";
      rawName = rawName.replace(INLINE_STARTER_RE, "").trim();
    }

    const name = sanitizePlayerName(rawName);
    if (!name) continue;

    const dedupeKey = name.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    players.push({
      id: `${number ?? "p"}-${dedupeKey.replace(/[^a-z0-9]/g, "").slice(0, 12) || players.length}`,
      name,
      ...(number !== undefined ? { number } : {}),
      ...(role !== undefined ? { role } : {}),
    });
  }

  return players;
}

export function splitRosterByRole(players: RosterPlayer[]): {
  starters: RosterPlayer[];
  subs: RosterPlayer[];
  hasRoles: boolean;
} {
  const hasRoles = players.some((p) => p.role === "starter" || p.role === "sub");
  if (!hasRoles) {
    return { starters: players, subs: [], hasRoles: false };
  }
  return {
    starters: players.filter((p) => p.role !== "sub"),
    subs: players.filter((p) => p.role === "sub"),
    hasRoles: true,
  };
}

export function serializeRosterPlayers(players: RosterPlayer[]): string {
  return (players || [])
    .map((p) => {
      const base = typeof p.number === "number" ? `${p.number} ${p.name}` : p.name;
      return p.role === "sub" ? `${base} (sub)` : base;
    })
    .join("\n");
}

export function formatRosterPlayerLabel(player: Pick<RosterPlayer, "name" | "number">): string {
  return player.number !== undefined ? `#${player.number} ${player.name}` : player.name;
}
