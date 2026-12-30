export interface ScenarioPlayer {
  id: string;
  name: string;
  number?: number;
  role: "starter" | "sub";
}

export interface ScenarioParticipant {
  name: string;
  players: ScenarioPlayer[];
}

export type ScenarioEvent =
  | { type: "toss"; winner_side: "home" | "away" }
  | { type: "clock_start"; elapsed_seconds: number; period?: string }
  | { type: "clock_stop"; elapsed_seconds: number; period?: string }
  | { type: "period_change"; period: string; elapsed_seconds: number }
  | {
      type: "goal";
      side: "home" | "away";
      minute?: number;
      scorer?: string;
      assist?: string;
    }
  | {
      type: "point";
      side: "home" | "away";
      points?: 1 | 2 | 3;
      scorer?: string;
      assist?: string;
      period?: string;
    }
  | {
      type: "undo";
      side: "home" | "away";
      target: "goal" | "point";
      points?: 1 | 2 | 3;
      reason?: string;
    }
  | { type: "yellow_card"; side: "home" | "away"; minute?: number; player?: string }
  | { type: "red_card"; side: "home" | "away"; minute?: number; player?: string }
  | { type: "corner"; side: "home" | "away"; minute?: number }
  | { type: "foul"; side: "home" | "away"; minute?: number; player?: string }
  | { type: "turnover"; side: "home" | "away"; minute?: number }
  | { type: "timeout"; side: "home" | "away"; minute?: number; period?: string }
  | {
      type: "substitution";
      side: "home" | "away";
      minute?: number;
      period?: string;
      player_out: string;
      player_in: string;
    }
  | { type: "match_end" };

export interface MatchScenario {
  id: string;
  sport_type:
    | "Football"
    | "Futsal"
    | "Basketball"
    | "Volleyball"
    | "Beach Volleyball"
    | "Badminton"
    | "Table Tennis"
    | "Pickleball"
    | "Tennis"
    | "Padel"
    | "Ultimate Frisbee";
  title: string;
  competition: string;
  venue: string;
  city: string;
  country: string;
  rules: Record<string, number | string | boolean>;
  participants: [ScenarioParticipant, ScenarioParticipant];
  events: ScenarioEvent[];
  expected: {
    final_score: { home: number; away: number };
    stats?: {
      yellow_cards?: { home: number; away: number };
      red_cards?: { home: number; away: number };
      corners?: { home: number; away: number };
      fouls?: { home: number; away: number };
      substitutions?: { home: number; away: number };
      timeouts?: { home: number; away: number };
      turnovers?: { home: number; away: number };
    };
    notifications: {
      no_duplicate_goals: boolean;
      no_stale_score_lines: boolean;
      no_object_react_child_crash: boolean;
      period_changes_included?: string[];
    };
  };
}
