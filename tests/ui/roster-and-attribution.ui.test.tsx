import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RosterModal from "@/components/RosterModal";
import {
  ScoreAttributionBar,
  SubstitutionModal,
  EventAttributionModal,
} from "@/components/scoreboard/ScoreAttributionBar";

const rpcMock = vi.fn().mockResolvedValue({ error: null });

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: (...args: any[]) => rpcMock(...args),
  },
}));

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    supabase: {
      rpc: (...args: any[]) => rpcMock(...args),
    },
  }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

describe("Web RosterModal, ScoreAttributionBar & SubstitutionModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpcMock.mockResolvedValue({ error: null });
  });

  it("RosterModal parses bulk players and saves via update_match_rosters RPC", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <RosterModal
        isOpen={true}
        onClose={onClose}
        matchId="match-1"
        teamNames={["Sporting CP", "FC Porto"]}
        initialRosters={[[], []]}
        onSaved={onSaved}
      />
    );

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "10 Pedro\n7 Diogo");
    await user.click(screen.getByRole("button", { name: /guardar plantel|save roster/i }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("update_match_rosters", {
        p_match_id: "match-1",
        p_team_index: 0,
        p_players: [
          { id: "10-pedro", name: "Pedro", number: 10 },
          { id: "7-diogo", name: "Diogo", number: 7 },
        ],
      });
      expect(onSaved).toHaveBeenCalledWith(0, [
        { id: "10-pedro", name: "Pedro", number: 10 },
        { id: "7-diogo", name: "Diogo", number: 7 },
      ]);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("RosterModal imports players from an uploaded CSV file", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <RosterModal
        isOpen={true}
        onClose={vi.fn()}
        matchId="match-csv"
        teamNames={["Sporting CP", "FC Porto"]}
        initialRosters={[[], []]}
      />
    );

    const fileInput = screen.getByLabelText(/importar csv ou txt|import csv or txt/i) as HTMLInputElement;
    const csvContent = "\uFEFFNumber;Name\n10;Gyokeres\nQuenda;57";
    const file = new File([csvContent], "roster.csv", { type: "text/csv" });
    if (typeof (file as any).text !== "function") {
      (file as any).text = async () => csvContent;
    }

    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(screen.getByText("Gyokeres")).toBeTruthy();
      expect(screen.getByText("Quenda")).toBeTruthy();
    });

    // Simulate parent re-render passing a new inline initialRosters array reference
    rerender(
      <RosterModal
        isOpen={true}
        onClose={vi.fn()}
        matchId="match-csv"
        teamNames={["Sporting CP", "FC Porto"]}
        initialRosters={[[], []]}
      />
    );

    expect(screen.getByText("Gyokeres")).toBeTruthy();
    expect(screen.getByText("Quenda")).toBeTruthy();
  });

  it("RosterModal preserves imported drafts when switching team tabs before saving", async () => {
    const user = userEvent.setup();
    render(
      <RosterModal
        isOpen={true}
        onClose={vi.fn()}
        matchId="match-tabs"
        teamNames={["Home FC", "Away FC"]}
        initialRosters={[[], []]}
      />
    );

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "10 Alice");
    await user.click(screen.getByRole("button", { name: "Away FC" }));
    await user.type(screen.getByRole("textbox"), "9 Bob");

    expect(screen.getByText("Bob")).toBeTruthy();
    expect(screen.queryByText("Alice")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Home FC/i }));
    expect(screen.getByText("Alice")).toBeTruthy();
    expect(screen.queryByText("Bob")).toBeNull();
  });

  it("ScoreAttributionBar captures scorer and assist for Football", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();

    render(
      <ScoreAttributionBar
        matchId="match-1"
        sportType="Football"
        pending={{
          idempotencyKey: "key-123",
          side: "home",
          label: "GOAL (Sporting CP)",
        }}
        players={[
          { id: "10-pedro", name: "Pedro", number: 10 },
          { id: "7-diogo", name: "Diogo", number: 7 },
        ]}
        onDismiss={onDismiss}
      />
    );

    await user.click(screen.getByRole("button", { name: "#10 Pedro" }));
    await user.click(screen.getByRole("button", { name: "#7 Diogo" }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("update_match_event_attribution", {
        p_match_id: "match-1",
        p_idempotency_key: "key-123",
        p_attribution: {
          scorer_name: "Pedro",
          assist_name: "Diogo",
        },
      });
      expect(onDismiss).toHaveBeenCalled();
    });
  });

  it("ScoreAttributionBar captures booked player_name for cards without assist step", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();

    render(
      <ScoreAttributionBar
        matchId="match-1"
        sportType="Football"
        pending={{
          idempotencyKey: "card-key-1",
          side: "away",
          kind: "card",
          label: "Yellow card (FC Porto)",
        }}
        players={[
          { id: "3-pepe", name: "Pepe", number: 3 },
          { id: "6-otavio", name: "Otávio", number: 6 },
        ]}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByText(/Who was booked\?|Quem viu o cartão\?/i)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "#3 Pepe" }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("update_match_event_attribution", {
        p_match_id: "match-1",
        p_idempotency_key: "card-key-1",
        p_attribution: {
          player_name: "Pepe",
        },
      });
      expect(onDismiss).toHaveBeenCalled();
    });
  });

  it("ScoreAttributionBar allows free-text quick-add when roster is empty", async () => {
    const user = userEvent.setup();
    const onPlayerAdded = vi.fn();
    const onDismiss = vi.fn();

    render(
      <ScoreAttributionBar
        matchId="match-2"
        sportType="Volleyball"
        pending={{
          idempotencyKey: "key-456",
          side: "away",
          label: "POINT",
        }}
        players={[]}
        onDismiss={onDismiss}
        onPlayerAdded={onPlayerAdded}
      />
    );

    const input = screen.getByRole("textbox");
    await user.type(input, "Lucas{enter}");

    await waitFor(() => {
      expect(onPlayerAdded).toHaveBeenCalledWith("away", {
        id: expect.any(String),
        name: "Lucas",
      });
      expect(rpcMock).toHaveBeenCalledWith("update_match_event_attribution", {
        p_match_id: "match-2",
        p_idempotency_key: "key-456",
        p_attribution: {
          scorer_name: "Lucas",
        },
      });
    });
  });

  it("SubstitutionModal submits playerOut and playerIn", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onClose = vi.fn();

    render(
      <SubstitutionModal
        isOpen={true}
        onClose={onClose}
        teamNames={["Sporting CP", "FC Porto"]}
        rosters={[
          [
            { id: "10-pedro", name: "Pedro", number: 10, role: "starter" },
            { id: "11-tiago", name: "Tiago", number: 11, role: "sub" },
          ],
          [],
        ]}
        onSubmit={onSubmit}
      />
    );

    await user.click(screen.getByRole("button", { name: "#10 Pedro" }));
    await user.click(screen.getByRole("button", { name: "#11 Tiago" }));
    await user.click(screen.getByRole("button", { name: /confirmar|confirm/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith("home", "Pedro", "Tiago");
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("SubstitutionModal shows substitution counter and limit warning", () => {
    render(
      <SubstitutionModal
        isOpen={true}
        onClose={vi.fn()}
        teamNames={["Sporting CP", "FC Porto"]}
        rosters={[[], []]}
        maxSubstitutions={5}
        substitutionsUsed={{ home: 5, away: 2 }}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByText("5/5")).toBeTruthy();
    expect(screen.getByText(/5 substituições atingido|Limit of 5 substitutions reached/i)).toBeTruthy();
  });

  it("EventAttributionModal updates scorer and assist by p_event_id", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <EventAttributionModal
        isOpen={true}
        onClose={onClose}
        matchId="match-1"
        sportType="Football"
        event={{ id: "ev-99", side: "home", minute: 42 }}
        teamName="Benfica"
        players={[
          { id: "14-pavlidis", name: "Pavlidis", number: 14 },
          { id: "11-dimaria", name: "Di María", number: 11 },
        ]}
        onSaved={onSaved}
      />
    );

    await user.click(screen.getAllByRole("button", { name: "#14 Pavlidis" })[0]);
    await user.click(screen.getAllByRole("button", { name: "#11 Di María" })[1]);
    await user.click(screen.getByRole("button", { name: /guardar|save/i }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("update_match_event_attribution", {
        p_match_id: "match-1",
        p_event_id: "ev-99",
        p_attribution: {
          scorer_name: "Pavlidis",
          assist_name: "Di María",
        },
      });
      expect(onSaved).toHaveBeenCalledWith("ev-99", {
        scorer_name: "Pavlidis",
        assist_name: "Di María",
      });
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("SubstitutionModal enforces FIVB Volleyball return pairing and locked players", async () => {
    const user = userEvent.setup();
    render(
      <SubstitutionModal
        isOpen={true}
        onClose={vi.fn()}
        teamNames={["Home", "Away"]}
        rosters={[
          [
            { id: "1-alice", name: "Alice", number: 1, role: "starter" },
            { id: "2-bruno", name: "Bruno", number: 2, role: "sub" },
            { id: "3-carla", name: "Carla", number: 3, role: "starter" },
            { id: "4-diogo", name: "Diogo", number: 4, role: "sub" },
          ],
          [],
        ]}
        maxSubstitutions={6}
        substitutionsUsed={{ home: 2, away: 0 }}
        volleyballSetSubs={{
          home: [
            { player_out: "Alice", player_in: "Bruno" },
            { player_out: "Carla", player_in: "Diogo" },
            { player_out: "Diogo", player_in: "Carla" },
          ],
          away: [],
        }}
        onSubmit={vi.fn()}
      />
    );

    // Carla completed return swap with Diogo, so Carla is locked in Step 1
    await user.click(screen.getByRole("button", { name: /show all|mostrar todos/i }));
    const carlaBtn = screen.getByRole("button", { name: "#3 Carla" }) as HTMLButtonElement;
    expect(carlaBtn.disabled).toBe(true);

    // Bruno is currently on court for Alice, so picking Bruno forces Alice as Player In
    await user.click(screen.getByRole("button", { name: "#2 Bruno" }));
    expect(screen.getByText(/FIVB rule: Bruno can only be replaced by Alice|Regra FIVB: Bruno só pode ser substituído por Alice/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "#1 Alice" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "#4 Diogo" })).toBeNull();
  });
});
