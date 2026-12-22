import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import MatchDetailClient from "./MatchDetailClient";
import {
  createInitialTennisScores,
  calculateTennisScore,
} from "@/lib/scoring/tennis-engine";
import type { MatchScores } from "@/lib/scoring/types";

let mockMatchData: any = null;
let mockEventsData: any[] = [];

vi.mock("next/navigation", () => ({
  useParams: () => ({ matchId: "contract-web-1" }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/i18n", async () => {
  const en = await import("@/lib/i18n/locales/en");
  return {
    useTranslation: () => ({
      locale: "en",
      t: (key: string) => {
        const parts = key.split(".");
        let cur: any = (en as any).en || (en as any).default || en;
        for (const p of parts) cur = cur?.[p];
        return typeof cur === "string" ? cur : key;
      },
    }),
  };
});

const { mockSupabaseClient } = vi.hoisted(() => {
  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "org-1" } }, error: null }),
    },
    from: vi.fn((table: string) => {
      if (table === "matches") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: mockMatchData, error: null }),
            })),
          })),
        };
      }
      if (table === "match_events") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn().mockResolvedValue({ data: mockEventsData, error: null }),
            })),
          })),
        };
      }
      const emptyListPromise = Promise.resolve({ data: [], error: null });
      const orderChain: any = {
        order: vi.fn(() => orderChain),
        then: emptyListPromise.then.bind(emptyListPromise),
      };
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({ data: null, error: null }),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            order: vi.fn(() => orderChain),
          })),
        })),
      };
    }),
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnValue({}),
    })),
    removeChannel: vi.fn(),
  };
  return { mockSupabaseClient: client };
});

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: { id: "org-1" },
    supabase: mockSupabaseClient,
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  supabase: mockSupabaseClient,
  getSupabaseBrowserClient: () => mockSupabaseClient,
}));

vi.mock("@/components/FollowButton", () => ({
  FollowButton: () => null,
  SportFavoriteButton: () => null,
}));

vi.mock("@/components/match/MatchAtmosphereBackground", () => ({
  default: () => null,
  MatchAtmosphereBackground: () => null,
}));

vi.mock("@/components/RuleModal", () => ({
  default: () => null,
}));

vi.mock("@/components/subscription/UpgradeModal", () => ({
  default: () => null,
}));

describe("Web MatchDetailClient Contract Tests", () => {
  beforeEach(() => {
    mockMatchData = null;
    mockEventsData = [];
  });

  it("renders real calculateTennisScore output (completed set 6-0 + live 30-15)", async () => {
    let state = createInitialTennisScores(0);
    for (let i = 0; i < 24; i++) {
      state = calculateTennisScore(state, 0, { max_sets: 3 });
    }
    state = calculateTennisScore(state, 0, { max_sets: 3 });
    state = calculateTennisScore(state, 0, { max_sets: 3 });
    state = calculateTennisScore(state, 1, { max_sets: 3 });

    const typedScores: MatchScores = state;

    mockMatchData = {
      id: "contract-web-1",
      sport_type: "Tennis",
      status: "ongoing",
      organizer_id: "org-1",
      tournament_id: null,
      participants: [{ name: "Carlos Alcaraz" }, { name: "Jannik Sinner" }],
      scores: typedScores,
      settings: { max_sets: 3 },
    };

    render(<MatchDetailClient />);

    await waitFor(() => {
      expect(screen.getByText("6")).toBeInTheDocument();
    });
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("15")).toBeInTheDocument();
  });

  it("reconciles Football goal + correct_goal events in Score Progress", async () => {
    mockMatchData = {
      id: "contract-web-1",
      sport_type: "Football",
      status: "ongoing",
      organizer_id: "org-1",
      tournament_id: null,
      participants: [{ name: "AAC" }, { name: "AAV" }],
      scores: { current: { home: 1, away: 0 }, football: { goals: { home: 1, away: 0 } } },
      settings: {},
    };
    mockEventsData = [
      { id: "e1", created_at: "2026-11-23T15:00:00Z", event_data: { type: "goal", side: "home", minute: 1 } },
      { id: "e2", created_at: "2026-11-23T15:01:00Z", event_data: { type: "goal", side: "away", minute: 2 } },
      { id: "e3", created_at: "2026-11-23T15:02:00Z", event_data: { type: "correct_goal", side: "away" } },
    ];

    render(<MatchDetailClient />);

    await waitFor(() => {
      expect(screen.getByText("1 goal")).toBeInTheDocument();
    });
    expect(screen.getByText("1'")).toBeInTheDocument();
    expect(screen.queryByText("2'")).not.toBeInTheDocument();
  });

  it("renders Football yellow card timeline and live clock on Overview", async () => {
    mockMatchData = {
      id: "contract-web-2",
      sport_type: "Football",
      status: "ongoing",
      organizer_id: "org-1",
      tournament_id: null,
      participants: [{ name: "SC Ribeirense" }, { name: "AD Briosa" }],
      scores: {
        current: { home: 0, away: 0 },
        football: {
          goals: [0, 0],
          period: "1ª Parte",
          elapsed_seconds: 60,
          is_clock_running: true,
          clock_started_at: Date.now() - 25_000,
          yellow_cards: { home: 1, away: 0 },
          red_cards: { home: 0, away: 0 },
        },
      },
      settings: { half_minutes: 40 },
    };
    mockEventsData = [
      {
        id: "c1",
        created_at: "2026-11-30T11:00:00Z",
        event_data: { type: "card", card: "yellow", side: "home", minute: 2 },
      },
    ];

    render(<MatchDetailClient />);

    await waitFor(() => {
      expect(screen.getByText("Yellow card")).toBeInTheDocument();
      expect(screen.getByText(/1ª Parte/)).toBeInTheDocument();
      expect(screen.getByText("01:25")).toBeInTheDocument();
    });
  });

  it("hides period indicator and caps completed Football match clock at regular time (80:00)", async () => {
    mockMatchData = {
      id: "contract-web-3",
      sport_type: "Football",
      status: "completed",
      organizer_id: "org-1",
      tournament_id: null,
      participants: [{ name: "SC Ribeirense" }, { name: "AD Briosa" }],
      scores: {
        current: { home: 1, away: 1 },
        football: {
          goals: [1, 1],
          period: "1",
          elapsed_seconds: 15897,
          is_clock_running: false,
          stoppage_minutes: 0,
        },
      },
      settings: { half_minutes: 40 },
    };
    mockEventsData = [];

    render(<MatchDetailClient />);

    await waitFor(() => {
      expect(screen.getByText("80:00")).toBeInTheDocument();
    });
    expect(screen.queryByText(/1\s*·/)).not.toBeInTheDocument();
    expect(screen.queryByText("264:57")).not.toBeInTheDocument();
  });

  it("caps completed Football match at extra time (110:00) and displays penalty shootout score", async () => {
    mockMatchData = {
      id: "contract-web-4",
      sport_type: "Football",
      status: "completed",
      organizer_id: "org-1",
      tournament_id: null,
      participants: [{ name: "SC Ribeirense" }, { name: "AD Briosa" }],
      scores: {
        current: { home: 2, away: 2 },
        football: {
          goals: [2, 2],
          period: "Fim do Jogo",
          elapsed_seconds: 7000,
          is_clock_running: false,
          stoppage_minutes: 0,
          went_to_extra_time: true,
          penalties: { home: 4, away: 3 },
        },
      },
      settings: { half_minutes: 40, extra_time_minutes: 15, tie_breaker: "extra_time_and_penalties" },
    };
    mockEventsData = [];

    render(<MatchDetailClient />);

    await waitFor(() => {
      expect(screen.getByText("110:00")).toBeInTheDocument();
      expect(screen.getByText(/Penalties:\s*4 - 3/i)).toBeInTheDocument();
    });
  });

  it("renders Football timeline events newest-first", async () => {
    mockMatchData = {
      id: "contract-web-5",
      sport_type: "Football",
      status: "ongoing",
      organizer_id: "org-1",
      tournament_id: null,
      participants: [{ name: "Football Club" }, { name: "Clube de Futebol" }],
      scores: {
        current: { home: 1, away: 1 },
        football: {
          goals: [1, 1],
          period: "2ª Parte",
          elapsed_seconds: 3840,
          is_clock_running: false,
          stoppage_minutes: 0,
        },
      },
      settings: { half_minutes: 45 },
    };
    mockEventsData = [
      {
        id: "ev-1",
        created_at: "2026-12-21T17:13:00Z",
        event_data: { type: "goal", side: "home", minute: 13, scorer_name: "Jogador" },
      },
      {
        id: "ev-2",
        created_at: "2026-12-21T17:46:00Z",
        event_data: { type: "goal", side: "away", minute: 46, scorer_name: "Individuo" },
      },
      {
        id: "ev-3",
        created_at: "2026-12-21T18:04:00Z",
        event_data: { type: "card", card: "red", side: "away", minute: 64 },
      },
    ];

    render(<MatchDetailClient />);

    await waitFor(() => {
      expect(screen.getByText("64'")).toBeInTheDocument();
    });

    const minute64 = screen.getByText("64'");
    const minute46 = screen.getByText("46'");
    const minute13 = screen.getByText("13'");
    expect(minute64.compareDocumentPosition(minute46) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(minute46.compareDocumentPosition(minute13) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
