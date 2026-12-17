import path from "node:path";
import fs from "node:fs";
import { test, expect } from "@playwright/test";

const OUT_DIR = path.resolve(__dirname, "../../../screenshots/parity/scoreboard/web");

const MATCHES = [
  { name: "01-scoreboard-tennis", id: "10000000-0000-0000-0000-000000000001", team: "Carlos Alcaraz" },
  { name: "02-scoreboard-basketball", id: "10000000-0000-0000-0000-000000000002", team: "Lisbon Lions" },
  { name: "03-scoreboard-football", id: "10000000-0000-0000-0000-000000000003", team: "FC Benfica" },
  { name: "04-scoreboard-volleyball", id: "10000000-0000-0000-0000-000000000007", team: "SL Benfica" },
  { name: "05-scoreboard-padel", id: "10000000-0000-0000-0000-000000000005", team: "Coello / Tapia" },
  { name: "06-scoreboard-beach-volleyball", id: "10000000-0000-0000-0000-000000000006", team: "Ahman / Hellvig" },
] as const;

test.describe("Live Scoreboard 6-Sport Parity Capture (Landscape Mobile)", () => {
  test.beforeAll(() => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  });

  test("captures all 6 sport scoreboards in 844x390 landscape as signed-in organizer", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));

    // Sign in as seeded organizer
    await page.goto("/?auth=login");
    await expect(page.getByPlaceholder(/enter your email/i)).toBeVisible({ timeout: 15_000 });
    await page.getByPlaceholder(/enter your email/i).fill("parity-org@scoreboard.local");
    await page.getByPlaceholder(/enter your password/i).fill("ParityTest123!");
    await page.getByRole("button", { name: /^sign in$/i }).last().click();
    await expect(page.getByRole("button", { name: /User menu/i })).toBeVisible({ timeout: 15_000 });

    for (const m of MATCHES) {
      await page.goto(`/match/${m.id}/scoreboard`);
      await expect(page.locator("body")).toContainText(m.team, { timeout: 15_000 });
      await expect(page.getByRole("button", { name: /End Match/i })).toBeVisible({ timeout: 15_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow on ${m.name}`).toBe(false);
      await page.screenshot({ path: path.join(OUT_DIR, `${m.name}.png`), fullPage: false });

      // Interactive scoring + Undo parity check per core sport engine
      if (m.name === "01-scoreboard-tennis") {
        await page.locator('button[title="POINT"]').first().click();
        await expect(page.locator("body")).toContainText("40", { timeout: 5_000 });
        await page.locator('button[title="-1"]').first().click();
        await expect(page.locator("body")).toContainText("30", { timeout: 5_000 });

        // End Match modal parity check (open + screenshot + cancel)
        await page.getByRole("button", { name: /End Match/i }).first().click();
        await expect(page.getByRole("button", { name: /^Cancel$/i })).toBeVisible({ timeout: 5_000 });
        await page.screenshot({ path: path.join(OUT_DIR, "01b-end-match-modal.png"), fullPage: false });
        await page.getByRole("button", { name: /^Cancel$/i }).click();
      } else if (m.name === "02-scoreboard-basketball") {
        await page.locator('button[title="+1"]').first().click();
        await expect(page.locator("body")).toContainText("73", { timeout: 5_000 });
        await page.locator('button[title="-1"]').first().click();
        await expect(page.locator("body")).toContainText("72", { timeout: 5_000 });
      } else if (m.name === "03-scoreboard-football") {
        await page.locator('button[title="+1 GOAL"]').first().click();
        await expect(page.locator("body")).toContainText("3", { timeout: 5_000 });
        await page.locator('button[title="-1"]').first().click();
        await expect(page.locator("body")).toContainText("2", { timeout: 5_000 });
      } else if (m.name === "04-scoreboard-volleyball") {
        await page.locator('button[title="POINT"]').first().click();
        await expect(page.locator("body")).toContainText("3", { timeout: 5_000 });
        await page.locator('button[title="-1"]').first().click();
        await expect(page.locator("body")).toContainText("2", { timeout: 5_000 });
      }
    }

    expect(errors, "Uncaught page errors").toEqual([]);
  });
});
