import path from "node:path";
import fs from "node:fs";
import { test, expect } from "@playwright/test";

const OUT_DIR = path.resolve(__dirname, "../../../screenshots/parity/web");
const SEEDED_TENNIS_MATCH_ID = "10000000-0000-0000-0000-000000000001";
const SEEDED_TOURNAMENT_ID = "20000000-0000-0000-0000-000000000001";

test.describe("Web/Mobile Parity Capture (Mobile Viewport)", () => {
  test.beforeAll(() => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  });

  test("captures guest and seeded screens without horizontal overflow or console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });

    const capture = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow on ${name}`).toBe(false);
      await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), fullPage: false });
    };

    // 01. Guest Landing
    await page.goto("/");
    await expect(page.getByText(/LIVE & RECENT MATCHES/i).first()).toBeVisible({ timeout: 15_000 });
    await capture("01-guest-landing");

    // 02. Terms & Conditions
    await page.goto("/terms");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15_000 });
    await capture("02-terms");

    // 03. Seeded Tennis Match Detail
    await page.goto(`/match/${SEEDED_TENNIS_MATCH_ID}`);
    await expect(page.getByText("Carlos Alcaraz").first()).toBeVisible({ timeout: 15_000 });
    await capture("03-match-detail-tennis");

    // 04. Match Detail - Rules tab
    await page.getByRole("button", { name: /Match Rules/i }).click();
    await capture("04-match-detail-rules");

    // 05. Seeded Tournament Detail
    await page.goto(`/tournament/${SEEDED_TOURNAMENT_ID}`);
    await expect(page.getByText("Parity Open 2026").first()).toBeVisible({ timeout: 15_000 });
    await capture("05-tournament-detail");

    // 06. Seeded Tournament Signup
    await page.goto(`/tournament/${SEEDED_TOURNAMENT_ID}/signup`);
    await expect(page.getByText("Parity Open 2026").first()).toBeVisible({ timeout: 15_000 });
    await capture("06-tournament-signup");

    fs.writeFileSync(
      path.join(OUT_DIR, "report.json"),
      JSON.stringify({ capturedAt: new Date().toISOString(), errors }, null, 2)
    );
    expect(errors.filter((e) => e.startsWith("pageerror:")), "Uncaught page errors").toEqual([]);
  });
});
