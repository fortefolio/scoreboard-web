import { describe, it, expect } from "vitest";
import {
  formatRosterPlayerLabel,
  isTeamRosterSport,
  parseBulkRosterText,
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
});
