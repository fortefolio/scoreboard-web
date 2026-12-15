import { describe, expect, it } from "vitest";
import {
  buildMatchParticipantFromSavedTeam,
  formatSavedTeamPlayersText,
  parseSavedTeamPlayersText,
} from "./savedTeams";

describe("Saved teams helpers", () => {
  it("parses numbered and plain player lines", () => {
    const parsed = parseSavedTeamPlayersText("10, João Neves\n27 - Rafa Silva\nDiogo Costa\n");
    expect(parsed).toEqual([
      { name: "João Neves", number: "10" },
      { name: "Rafa Silva", number: "27" },
      { name: "Diogo Costa" },
    ]);
    expect(formatSavedTeamPlayersText(parsed)).toBe(
      "10, João Neves\n27, Rafa Silva\nDiogo Costa"
    );
  });

  it("builds match participant object with roster when saved team has players", () => {
    const participant = buildMatchParticipantFromSavedTeam("Ignored", {
      id: "t1",
      owner_id: "u1",
      name: "SL Benfica",
      sport_type: "Football",
      players: [{ name: "Rafa", number: "27" }],
    });
    expect(participant).toEqual({
      name: "SL Benfica",
      roster: [{ name: "Rafa", number: "27" }],
    });

    expect(buildMatchParticipantFromSavedTeam("  Manual Team  ", null)).toEqual({
      name: "Manual Team",
    });
  });
});
