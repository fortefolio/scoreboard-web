import { describe, it, expect } from "vitest";
import {
  formatRosterPlayerLabel,
  getDefaultMaxSubstitutions,
  getVolleyballSetConstraints,
  isTeamRosterSport,
  parseBulkRosterText,
  splitRosterByRole,
  supportsAssists,
  supportsSubstitutions,
} from "./roster";

describe("roster helpers", () => {
  it("parses bulk lines with optional jersey numbers and strips accidental emails/HTML", () => {
    const input = `
      #10 João Silva
      7 - Pedro Costa
      9, André Matos andre@example.com
      <b>Diogo</b>
      10 João Silva
    `;

    const parsed = parseBulkRosterText(input);
    expect(parsed).toHaveLength(4);
    expect(parsed[0]).toMatchObject({ number: 10, name: "João Silva" });
    expect(parsed[1]).toMatchObject({ number: 7, name: "Pedro Costa" });
    expect(parsed[2]).toMatchObject({ number: 9, name: "André Matos" });
    expect(parsed[3]).toMatchObject({ name: "Diogo" });
    expect(formatRosterPlayerLabel(parsed[0])).toBe("#10 João Silva");
  });

  it("caps roster size at 30 players", () => {
    const lines = Array.from({ length: 40 }, (_, i) => `${i + 1} Player ${i + 1}`).join("\n");
    expect(parseBulkRosterText(lines)).toHaveLength(30);
  });

  it("identifies team roster sports, assists, and substitutions", () => {
    expect(isTeamRosterSport("Football")).toBe(true);
    expect(isTeamRosterSport("Futsal")).toBe(true);
    expect(isTeamRosterSport("Basketball")).toBe(true);
    expect(isTeamRosterSport("Volleyball")).toBe(true);
    expect(isTeamRosterSport("Tennis")).toBe(false);

    expect(supportsAssists("Basketball")).toBe(true);
    expect(supportsAssists("Volleyball")).toBe(false);
    expect(supportsSubstitutions("Volleyball")).toBe(true);
  });

  it("parses CSV, European semicolon CSV, and Excel/Sheets tab-separated pastes", () => {
    const csv = `\uFEFFNumber,Name\n"10","João Silva"\nPedro Costa;7\nAndré Matos\t14\nJogador;Número\n"Diogo"`;
    const parsed = parseBulkRosterText(csv);
    expect(parsed).toHaveLength(4);
    expect(parsed[0]).toMatchObject({ number: 10, name: "João Silva" });
    expect(parsed[1]).toMatchObject({ number: 7, name: "Pedro Costa" });
    expect(parsed[2]).toMatchObject({ number: 14, name: "André Matos" });
    expect(parsed[3]).toMatchObject({ name: "Diogo" });
  });

  it("parses starters and substitutes via sections, inline tags, or 3rd CSV column", () => {
    const input = `Starters:\n10 Orkun Kökçü\nSubstitutes:\n8 Fredrik Aursnes\n17 Kerem (sub)\n14,Pavlidis,sub`;
    const parsed = parseBulkRosterText(input);
    const { starters, subs, hasRoles } = splitRosterByRole(parsed);
    expect(hasRoles).toBe(true);
    expect(starters.map((p) => p.name)).toEqual(["Orkun Kökçü"]);
    expect(subs.map((p) => p.name)).toEqual(["Fredrik Aursnes", "Kerem", "Pavlidis"]);
  });

  it("provides sport-specific substitution defaults and enforces FIVB Volleyball pairing rules", () => {
    expect(getDefaultMaxSubstitutions("Football")).toBe(5);
    expect(getDefaultMaxSubstitutions("Volleyball")).toBe(6);
    expect(getDefaultMaxSubstitutions("Futsal")).toBeNull();
    expect(getDefaultMaxSubstitutions("Basketball")).toBeNull();

    // Starter A replaced by B -> B can only be replaced back by A
    const open = getVolleyballSetConstraints([{ player_out: "Alice", player_in: "Bruno" }]);
    expect(open.mustReplaceWith.get("bruno")).toBe("Alice");
    expect(open.lockedPlayers.size).toBe(0);

    // Return swap B -> A locks both A and B for the remainder of the set
    const closed = getVolleyballSetConstraints([
      { player_out: "Alice", player_in: "Bruno" },
      { player_out: "Bruno", player_in: "Alice" },
    ]);
    expect(closed.mustReplaceWith.size).toBe(0);
    expect(closed.lockedPlayers.has("alice")).toBe(true);
    expect(closed.lockedPlayers.has("bruno")).toBe(true);
  });
});
