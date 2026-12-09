import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RosterModal from "@/components/RosterModal";
import {
  ScoreAttributionBar,
  SubstitutionModal,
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
            { id: "10-pedro", name: "Pedro", number: 10 },
            { id: "11-tiago", name: "Tiago", number: 11 },
          ],
          [],
        ]}
        onSubmit={onSubmit}
      />
    );

    await user.click(screen.getAllByRole("button", { name: "#10 Pedro" })[0]);
    await user.click(screen.getAllByRole("button", { name: "#11 Tiago" })[1]);
    await user.click(screen.getByRole("button", { name: /confirmar|confirm/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith("home", "Pedro", "Tiago");
      expect(onClose).toHaveBeenCalled();
    });
  });
});
