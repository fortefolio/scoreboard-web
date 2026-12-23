import type { Translations } from "@/lib/i18n/types";

export type SportScoringModel = "racket_games" | "rally_sets" | "goals" | "basketball";

export interface SportDefinition {
  /** Canonical sport_type value stored in Supabase (matches & tournaments). */
  value:
    | "Badminton"
    | "Basketball"
    | "Beach Volleyball"
    | "Football"
    | "Futsal"
    | "Padel"
    | "Pickleball"
    | "Table Tennis"
    | "Tennis"
    | "Ultimate Frisbee"
    | "Volleyball";
  /** Lowercase snake_case slug used for preferences and identifiers. */
  slug:
    | "badminton"
    | "basketball"
    | "beach_volleyball"
    | "football"
    | "futsal"
    | "padel"
    | "pickleball"
    | "table_tennis"
    | "tennis"
    | "ultimate_frisbee"
    | "volleyball";
  /** Key under `t("sports.<key>")`. */
  i18nKey: Exclude<keyof Translations["sports"], "all">;
  /** Shared scoring engine family. */
  scoringModel: SportScoringModel;
}

/**
 * Single source of truth for all supported sports, ordered alphabetically.
 */
export const SUPPORTED_SPORTS: readonly SportDefinition[] = [
  { value: "Badminton", slug: "badminton", i18nKey: "badminton", scoringModel: "rally_sets" },
  { value: "Basketball", slug: "basketball", i18nKey: "basketball", scoringModel: "basketball" },
  { value: "Beach Volleyball", slug: "beach_volleyball", i18nKey: "beachVolleyball", scoringModel: "rally_sets" },
  { value: "Football", slug: "football", i18nKey: "football", scoringModel: "goals" },
  { value: "Futsal", slug: "futsal", i18nKey: "futsal", scoringModel: "goals" },
  { value: "Padel", slug: "padel", i18nKey: "padel", scoringModel: "racket_games" },
  { value: "Pickleball", slug: "pickleball", i18nKey: "pickleball", scoringModel: "rally_sets" },
  { value: "Table Tennis", slug: "table_tennis", i18nKey: "tableTennis", scoringModel: "rally_sets" },
  { value: "Tennis", slug: "tennis", i18nKey: "tennis", scoringModel: "racket_games" },
  { value: "Ultimate Frisbee", slug: "ultimate_frisbee", i18nKey: "ultimateFrisbee", scoringModel: "goals" },
  { value: "Volleyball", slug: "volleyball", i18nKey: "volleyball", scoringModel: "rally_sets" },
] as const;

export type SportValue = (typeof SUPPORTED_SPORTS)[number]["value"];
export type SportSlug = (typeof SUPPORTED_SPORTS)[number]["slug"];
export type BackgroundSportSlug =
  | "basketball"
  | "beach_volleyball"
  | "football"
  | "padel"
  | "tennis"
  | "volleyball";

export const SUPPORTED_SPORT_VALUES: SportValue[] = SUPPORTED_SPORTS.map((s) => s.value);
export const SUPPORTED_SPORT_SLUGS: SportSlug[] = SUPPORTED_SPORTS.map((s) => s.slug);

export function findSport(input?: string | null): SportDefinition | undefined {
  if (!input) return undefined;
  const normalized = input.trim().toLowerCase().replace(/\s+/g, "_");
  return SUPPORTED_SPORTS.find(
    (s) => s.slug === normalized || s.value.toLowerCase() === input.trim().toLowerCase()
  );
}

export function getSportScoringModel(sport?: string | null): SportScoringModel {
  const found = findSport(sport);
  if (found) return found.scoringModel;
  const s = (sport || "").toLowerCase();
  if (
    s.includes("futsal") ||
    s.includes("football") ||
    s.includes("soccer") ||
    s.includes("ultimate") ||
    s.includes("frisbee")
  ) {
    return "goals";
  }
  if (s.includes("basket")) return "basketball";
  if (s.includes("tennis") && !s.includes("table")) return "racket_games";
  if (s.includes("padel")) return "racket_games";
  return "rally_sets";
}

export function isGoalBasedSport(sport?: string | null): boolean {
  return getSportScoringModel(sport) === "goals";
}

export function isRacketGameSport(sport?: string | null): boolean {
  return getSportScoringModel(sport) === "racket_games";
}

export function isRallySetSport(sport?: string | null): boolean {
  return getSportScoringModel(sport) === "rally_sets";
}

/**
 * Normalizes a free-form sport label into a canonical sport slug.
 */
export function normalizeSportType(sport?: string | null): SportSlug {
  const s = (sport || "").toLowerCase().trim();

  if (s.includes("padel")) return "padel";
  if (s.includes("pickleball")) return "pickleball";
  if (s.includes("badminton")) return "badminton";
  if (s.includes("table tennis") || s.includes("table_tennis") || s.includes("ténis de mesa")) {
    return "table_tennis";
  }
  if (s.includes("futsal")) return "futsal";
  if (s.includes("ultimate") || s.includes("frisbee")) return "ultimate_frisbee";
  if (
    s.includes("beach volleyball") ||
    s.includes("beach_volleyball") ||
    s.includes("beachvolleyball")
  ) {
    return "beach_volleyball";
  }
  if (s.includes("volleyball")) return "volleyball";
  if (s.includes("basketball") || s.includes("basket")) return "basketball";
  if (s.includes("football") || s.includes("soccer") || s.includes("futebol")) {
    return "football";
  }
  if (s.includes("tennis") || s.includes("ténis")) return "tennis";

  return "tennis";
}

/**
 * Maps any supported sport slug to one of the 6 existing background `.webp` assets.
 */
export function getBackgroundSportSlug(sport?: string | null): BackgroundSportSlug {
  const slug = normalizeSportType(sport);
  switch (slug) {
    case "futsal":
    case "ultimate_frisbee":
      return "football";
    case "pickleball":
    case "table_tennis":
      return "padel";
    case "badminton":
      return "tennis";
    default:
      return slug;
  }
}

export function normalizeSportSlug(input?: string | null): SportSlug {
  const matched = findSport(input);
  if (matched) return matched.slug;
  return normalizeSportType(input);
}

export function getDefaultTournamentRules(sport: string): {
  max_sets?: number;
  points_per_set?: number;
  deciding_set_points?: number;
  point_cap?: number;
  no_ad?: boolean;
  period_duration?: number;
  half_minutes?: number;
} {
  switch (findSport(sport)?.value ?? sport) {
    case "Tennis":
      return { max_sets: 3, points_per_set: 6 };
    case "Volleyball":
      return { max_sets: 5, points_per_set: 25, deciding_set_points: 15 };
    case "Beach Volleyball":
      return { max_sets: 3, points_per_set: 21, deciding_set_points: 15 };
    case "Pickleball":
      return { max_sets: 3, points_per_set: 11, deciding_set_points: 11 };
    case "Badminton":
      return { max_sets: 3, points_per_set: 21, deciding_set_points: 21, point_cap: 30 };
    case "Table Tennis":
      return { max_sets: 5, points_per_set: 11, deciding_set_points: 11 };
    case "Padel":
      return { max_sets: 3, points_per_set: 6, no_ad: true };
    case "Football":
      return { period_duration: 45, half_minutes: 45 };
    case "Futsal":
      return { period_duration: 20, half_minutes: 20 };
    case "Ultimate Frisbee":
      return { period_duration: 50, half_minutes: 50, points_per_set: 15 };
    case "Basketball":
      return { period_duration: 10 };
    default:
      return {};
  }
}
