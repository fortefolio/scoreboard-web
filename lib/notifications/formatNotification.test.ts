import { describe, expect, it } from "vitest";
import {
  extractNotificationScorePill,
  formatNotificationTitle,
} from "./formatNotification";

describe("formatNotification", () => {
  it("localizes goal/card titles with delta in pt and en", () => {
    expect(
      formatNotificationTitle("Goal for SC Ribeirense! (+1)", { delta: 1 }, "pt")
    ).toBe("Golo · SC Ribeirense (+1)");
    expect(
      formatNotificationTitle("Goal for SC Ribeirense! (+1)", { delta: 1 }, "en")
    ).toBe("Goal · SC Ribeirense (+1)");
    expect(
      formatNotificationTitle("Yellow Card: SC Ribeirense vs AD Briosa", {}, "pt")
    ).toBe("Cartão Amarelo · SC Ribeirense vs AD Briosa");
    expect(
      formatNotificationTitle(
        "Yellow Card: SC Ribeirense vs AD Briosa",
        { updated_side: "away", team1_name: "SC Ribeirense", team2_name: "AD Briosa" },
        "en"
      )
    ).toBe("Yellow Card · AD Briosa");
    expect(
      formatNotificationTitle(
        "Red Card: SC Ribeirense vs AD Briosa",
        { updated_side: "home", team1_name: "SC Ribeirense", team2_name: "AD Briosa" },
        "pt"
      )
    ).toBe("Cartão Vermelho · SC Ribeirense");
  });

  it("extracts structured score pill with updated_side from data", () => {
    const pill = extractNotificationScorePill(
      "Goal for SC Ribeirense! (+1)",
      "SC Ribeirense 1 - 1 AD Briosa Talent",
      {
        team1_name: "SC Ribeirense",
        team2_name: "AD Briosa Talent",
        updated_side: "home",
        delta: 1,
        scores: { current: { home: 1, away: 1 } },
      }
    );
    expect(pill).toEqual({
      team1: "SC Ribeirense",
      team2: "AD Briosa Talent",
      score1: 1,
      score2: 1,
      updatedSide: "home",
      delta: 1,
    });
  });

  it("falls back to parsing legacy title/body when updated_side is absent", () => {
    const pill = extractNotificationScorePill(
      "Goal for AD Briosa Talent!",
      "SC Ribeirense 1 - 2 AD Briosa Talent",
      {}
    );
    expect(pill).toEqual({
      team1: "SC Ribeirense",
      team2: "AD Briosa Talent",
      score1: 1,
      score2: 2,
      updatedSide: "away",
      delta: null,
    });
  });
});
