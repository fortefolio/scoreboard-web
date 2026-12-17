import { SUPPORTED_SPORTS, type SportSlug, type SportScoringModel } from "@/lib/sports";

export interface SportNotifPref {
  enabled: boolean;
  sets?: boolean;
  games?: boolean;
  points?: boolean;
  goals?: boolean;
  cards?: boolean;
  quarters?: boolean;
}

export type PerSportNotifMap = Record<SportSlug, SportNotifPref>;

function defaultForModel(model: SportScoringModel): SportNotifPref {
  switch (model) {
    case "racket_games":
      return { enabled: true, sets: true, games: false };
    case "rally_sets":
      return { enabled: true, sets: true, points: false };
    case "goals":
      return { enabled: true, goals: true, cards: true };
    case "basketball":
      return { enabled: true, points: true, quarters: true };
  }
}

export function buildDefaultPerSportPrefs(): PerSportNotifMap {
  const map = {} as PerSportNotifMap;
  for (const s of SUPPORTED_SPORTS) {
    map[s.slug] = defaultForModel(s.scoringModel);
  }
  return map;
}

export function resolvePerSportPrefs(notif: any): PerSportNotifMap {
  const defaults = buildDefaultPerSportPrefs();
  const raw = notif?.by_sport;
  if (!raw || typeof raw !== "object") return defaults;

  for (const s of SUPPORTED_SPORTS) {
    const entry = raw[s.slug];
    if (entry && typeof entry === "object") {
      defaults[s.slug] = {
        ...defaults[s.slug],
        ...entry,
        enabled: entry.enabled !== false,
      };
    }
  }
  return defaults;
}

export function getSportNotifStatusLabel(
  pref: SportNotifPref,
  model: SportScoringModel,
  locale: string
): { label: string; active: boolean } {
  const isPt = locale === "pt";
  if (!pref.enabled) {
    return { label: isPt ? "Silenciado" : "Muted", active: false };
  }
  if (model === "racket_games") {
    if (pref.sets && pref.games) return { label: isPt ? "Sets + Jogos" : "Sets + Games", active: true };
    if (pref.sets) return { label: isPt ? "Apenas Sets" : "Sets only", active: true };
    if (pref.games) return { label: isPt ? "Apenas Jogos" : "Games only", active: true };
  } else if (model === "rally_sets") {
    if (pref.sets && pref.points) return { label: isPt ? "Sets + Pontos" : "Sets + Points", active: true };
    if (pref.sets) return { label: isPt ? "Apenas Sets" : "Sets only", active: true };
    if (pref.points) return { label: isPt ? "Apenas Pontos" : "Points only", active: true };
  } else if (model === "goals") {
    if (pref.goals && pref.cards) return { label: isPt ? "Tudo ativo" : "All active", active: true };
    if (pref.goals) return { label: isPt ? "Apenas Golos" : "Goals only", active: true };
    if (pref.cards) return { label: isPt ? "Apenas Cartões" : "Cards only", active: true };
  } else if (model === "basketball") {
    if (pref.points && pref.quarters) return { label: isPt ? "Tudo ativo" : "All active", active: true };
    if (pref.points) return { label: isPt ? "Apenas Pontos" : "Points only", active: true };
    if (pref.quarters) return { label: isPt ? "Apenas Períodos" : "Periods only", active: true };
  }
  return { label: isPt ? "Silenciado" : "Muted", active: false };
}
