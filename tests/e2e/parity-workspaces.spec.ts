import path from "node:path";
import fs from "node:fs";
import { test, expect } from "@playwright/test";

const OUT_DIR = path.resolve(__dirname, "../../../screenshots/parity/workspaces/web");
const BRACKET_TOURNAMENT_ID = "20000000-0000-0000-0000-000000000002";

test.describe("Signed-in Workspaces, Notifications, Settings & Bracket Parity", () => {
  test.beforeAll(() => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  });

  test("captures signed-in workspace, notification, settings, and bracket screens", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));

    // Sign in as parity-org@scoreboard.local
    await page.goto("/?auth=login");
    await expect(page.getByPlaceholder(/enter your email/i)).toBeVisible({ timeout: 15_000 });
    await page.getByPlaceholder(/enter your email/i).fill("parity-org@scoreboard.local");
    await page.getByPlaceholder(/enter your password/i).fill("ParityTest123!");
    await page.getByRole("button", { name: /^sign in$/i }).last().click();
    await expect(page.getByRole("button", { name: /User menu/i })).toBeVisible({ timeout: 15_000 });

    const capture = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow on ${name}`).toBe(false);
      await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), fullPage: false });
    };

    // 01. My Matches
    await page.goto("/my-matches");
    await expect(page.getByText(/Carlos Alcaraz/i).first()).toBeVisible({ timeout: 15_000 });
    await capture("01-my-matches");

    // 02. My Tournaments
    await page.goto("/my-tournaments");
    await expect(page.getByText(/Parity Open 2026/i).first()).toBeVisible({ timeout: 15_000 });
    await capture("02-my-tournaments");

    // 03. Umpire Matches
    await page.goto("/umpire-matches");
    await expect(page.getByText(/Casper Ruud/i).first()).toBeVisible({ timeout: 15_000 });
    await capture("03-umpire-matches");

    // 04. Notifications
    await page.goto("/notifications");
    await expect(page.getByText(/Umpire Appointment Accepted/i).first()).toBeVisible({ timeout: 15_000 });
    await capture("04-notifications");

    // 05. Settings
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: /^Settings$/i })).toBeVisible({ timeout: 15_000 });
    await capture("05-settings");

    // 06. Active Tournament Bracket
    await page.goto(`/tournament/${BRACKET_TOURNAMENT_ID}?tab=bracket`);
    await expect(page.getByText(/Parity Masters Bracket/i).first()).toBeVisible({ timeout: 15_000 });
    await capture("06-tournament-bracket");

    expect(errors, "Uncaught page errors").toEqual([]);
  });
});
