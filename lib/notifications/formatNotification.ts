export interface NotificationScorePillData {
  team1: string;
  team2: string;
  score1: number;
  score2: number;
  updatedSide: "home" | "away" | null;
  delta: number | null;
}

export function formatNotificationRelativeTime(dateString: string, locale: string): string {
  const isPt = locale === "pt";
  const now = new Date();
  const date = new Date(dateString);
  const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));

  if (diffInMinutes < 1) return isPt ? "Agora mesmo" : "Just now";
  if (diffInMinutes < 60) return isPt ? `${diffInMinutes} min` : `${diffInMinutes} mins`;

  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return isPt ? `${diffInHours} h` : `${diffInHours} hours`;

  return date.toLocaleDateString(isPt ? "pt-PT" : "en-GB", { month: "short", day: "numeric" });
}

export function formatNotificationTitle(title: string, data: Record<string, any> | undefined, locale: string): string {
  if (!title) return "";
  const isPt = locale === "pt";
  const deltaSuffix = typeof data?.delta === "number" && data.delta > 0 ? ` (+${data.delta})` : "";
  const actorTeam =
    data?.updated_side === "home"
      ? data?.team1_name
      : data?.updated_side === "away"
      ? data?.team2_name
      : null;

  // Stacked per-match notification format uses `Team1 - Team2` as title + `data.history` for events.
  // For in-app cards (which already render the team names in the score pill), show the latest event as the headline.
  const latestEvent =
    Array.isArray(data?.history) && typeof data.history[0] === "string"
      ? data.history[0].trim()
      : "";
  if (latestEvent) {
    if (data?.type === "match_completed") {
      const colonIdx = latestEvent.indexOf(":");
      const scoresPart = colonIdx !== -1 ? latestEvent.slice(colonIdx + 1).trim() : "";
      const base = isPt ? "Fim do Jogo" : "Match Ended";
      return scoresPart ? `${base} · ${scoresPart}` : base;
    }
    if (data?.type === "match_started") {
      return isPt ? "Jogo Iniciado" : "Match Started";
    }
    if (data?.event_kind === "goal" && actorTeam) {
      return isPt ? `Golo · ${actorTeam}${deltaSuffix}` : `Goal · ${actorTeam}${deltaSuffix}`;
    }
    if (data?.event_kind === "red_card" && actorTeam) {
      return isPt ? `Cartão Vermelho · ${actorTeam}` : `Red Card · ${actorTeam}`;
    }
    if (data?.event_kind === "yellow_card" && actorTeam) {
      return isPt ? `Cartão Amarelo · ${actorTeam}` : `Yellow Card · ${actorTeam}`;
    }
    return latestEvent;
  }

  const goalMatch = title.match(/^Goal for (.+?)!(?:\s*\(\+\d+\))?$/);
  if (goalMatch) {
    return isPt ? `Golo · ${goalMatch[1]}${deltaSuffix}` : `Goal · ${goalMatch[1]}${deltaSuffix}`;
  }

  const scoreMatch = title.match(/^Score for (.+?)!(?:\s*\(\+\d+\))?$/);
  if (scoreMatch) {
    return isPt ? `Ponto · ${scoreMatch[1]}${deltaSuffix}` : `Score · ${scoreMatch[1]}${deltaSuffix}`;
  }

  if (title.startsWith("Yellow Card: ")) {
    const subject = actorTeam || title.slice("Yellow Card: ".length);
    return isPt ? `Cartão Amarelo · ${subject}` : `Yellow Card · ${subject}`;
  }

  if (title.startsWith("Red Card: ")) {
    const subject = actorTeam || title.slice("Red Card: ".length);
    return isPt ? `Cartão Vermelho · ${subject}` : `Red Card · ${subject}`;
  }

  if (title.startsWith("Score Update: ") && actorTeam) {
    return isPt ? `Ponto · ${actorTeam}${deltaSuffix}` : `Score Update · ${actorTeam}${deltaSuffix}`;
  }

  if (title.startsWith("Match Started: ")) {
    const rest = title.slice("Match Started: ".length);
    return isPt ? `Jogo Iniciado · ${rest}` : `Match Started · ${rest}`;
  }

  if (title.startsWith("Match Ended: ")) {
    const rest = title.slice("Match Ended: ".length);
    return isPt ? `Fim do Jogo · ${rest}` : `Match Ended · ${rest}`;
  }

  return title;
}

export function extractNotificationScorePill(
  title: string,
  body: string | null | undefined,
  data: Record<string, any> | undefined
): NotificationScorePillData | null {
  const scores = data?.scores;
  const rawS1 = scores?.current?.home ?? scores?.home ?? scores?.team1;
  const rawS2 = scores?.current?.away ?? scores?.away ?? scores?.team2;
  const hasFinalSets =
    Array.isArray(scores?.final_sets) &&
    scores.final_sets.length >= 2 &&
    typeof scores.final_sets[0] === "number" &&
    typeof scores.final_sets[1] === "number";
  const useFinalSets =
    hasFinalSets && (data?.status === "completed" || (rawS1 === 0 && rawS2 === 0));
  const s1 = useFinalSets ? scores.final_sets[0] : rawS1;
  const s2 = useFinalSets ? scores.final_sets[1] : rawS2;

  if (typeof s1 === "number" && typeof s2 === "number" && data?.team1_name && data?.team2_name) {
    return {
      team1: data.team1_name,
      team2: data.team2_name,
      score1: s1,
      score2: s2,
      updatedSide: data.updated_side === "home" || data.updated_side === "away" ? data.updated_side : null,
      delta: typeof data.delta === "number" ? data.delta : null,
    };
  }

  // Fallback for existing notifications stored before team1_name/updated_side were added
  if (body) {
    const match = body.match(/^(.+?)\s+(\d+)\s*-\s*(\d+)\s+(.+?)(?:\s*·.*)?$/);
    if (match) {
      const team1 = match[1].trim();
      const score1 = Number(match[2]);
      const score2 = Number(match[3]);
      const team2 = match[4].trim();

      let updatedSide: "home" | "away" | null = null;
      const scorerMatch = title?.match(/^(?:Goal|Score) for (.+?)!(?:\s*\(\+\d+\))?$/);
      if (scorerMatch) {
        if (scorerMatch[1] === team1) updatedSide = "home";
        else if (scorerMatch[1] === team2) updatedSide = "away";
      }

      return { team1, team2, score1, score2, updatedSide, delta: null };
    }
  }

  return null;
}

export function getNotificationHistoryLines(
  body: string | null | undefined,
  data: Record<string, any> | undefined
): string[] {
  const rawLines = Array.isArray(data?.history)
    ? data.history.filter(
        (line): line is string => typeof line === "string" && line.trim().length > 0
      )
    : typeof body === "string" && body.includes("\n")
    ? body
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  if (rawLines.length === 0) return [];

  // The card headline already shows the latest event (e.g. "Match Ended"),
  // so skip the first entry when multiple stacked events are present.
  return rawLines.length > 1 ? rawLines.slice(1) : [];
}
