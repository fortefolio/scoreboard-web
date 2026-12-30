import { test, expect, type Page } from "@playwright/test";
import type { MatchScenario, ScenarioEvent } from "../scenarios/types";
import football from "../scenarios/football-benfica-sporting.json";
import futsal from "../scenarios/futsal-brazil-argentina.json";
import basketball from "../scenarios/basketball-benfica-porto-fiba.json";
import volleyball from "../scenarios/volleyball-kairos-viana-liga-una.json";
import badminton from "../scenarios/badminton-axelsen-vitidsarn-2024.json";
import rallyAndRacket from "../scenarios/rally-and-racket-scenarios.json";

const ALL_SCENARIOS: MatchScenario[] = [
  football as unknown as MatchScenario,
  futsal as unknown as MatchScenario,
  basketball as unknown as MatchScenario,
  volleyball as unknown as MatchScenario,
  badminton as unknown as MatchScenario,
  ...(rallyAndRacket as unknown as MatchScenario[]),
];

const SUPABASE_URL = process.env.PLAYWRIGHT_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_ANON_KEY =
  process.env.PLAYWRIGHT_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const SERVICE_ROLE_KEY = process.env.PLAYWRIGHT_SUPABASE_SERVICE_ROLE_KEY || "";
const TEST_EMAIL = process.env.PLAYWRIGHT_TEST_USER_EMAIL || "nightly-e2e@test.local";
const TEST_PASSWORD = process.env.PLAYWRIGHT_TEST_USER_PASSWORD || "NightlyE2E!Local1";
const ALLOW_PROD = process.env.ALLOW_PROD_E2E === "true";

const isProdUrl = SUPABASE_URL.includes("olidavpunnwkhbxihvue.supabase.co");
const isLocalUrl = SUPABASE_URL.includes("127.0.0.1") || SUPABASE_URL.includes("localhost");
const canRunLive = Boolean(
  SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    (!isProdUrl || ALLOW_PROD) &&
    ((isLocalUrl && SERVICE_ROLE_KEY) || (process.env.PLAYWRIGHT_TEST_USER_EMAIL && process.env.PLAYWRIGHT_TEST_USER_PASSWORD))
);

async function ensureLocalTestUser() {
  if (!isLocalUrl || !SERVICE_ROLE_KEY) return;
  await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      email_confirm: true,
    }),
  }).catch(() => {});
}

async function signInAndCreateMatch(
  scenario: MatchScenario
): Promise<{ accessToken: string; userId: string; matchId: string }> {
  await ensureLocalTestUser();

  const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  if (!authRes.ok) {
    throw new Error(`Staging auth failed: ${authRes.status} ${await authRes.text()}`);
  }
  const authData = (await authRes.json()) as { access_token: string; user: { id: string } };
  const accessToken = authData.access_token;
  const userId = authData.user.id;

  const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/matches`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      organizer_id: userId,
      umpire_id: userId,
      umpire_invite_status: "accepted",
      sport_type: scenario.sport_type,
      status: "ongoing",
      court: scenario.venue,
      location_city: scenario.city,
      location_country: scenario.country,
      settings: scenario.rules,
      participants: scenario.participants.map((p) => ({ name: p.name, players: p.players })),
    }),
  });
  if (!insertRes.ok) {
    throw new Error(`Match insert failed: ${insertRes.status} ${await insertRes.text()}`);
  }
  const rows = (await insertRes.json()) as Array<{ id: string }>;
  return { accessToken, userId, matchId: rows[0].id };
}

async function deleteMatch(matchId: string, accessToken: string) {
  await fetch(`${SUPABASE_URL}/rest/v1/matches?id=eq.${matchId}`, {
    method: "DELETE",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

async function replayEvent(page: Page, sportType: string, ev: ScenarioEvent) {
  const sideIdx = "side" in ev && ev.side === "away" ? 1 : 0;

  if (ev.type === "toss") {
    const tossButtons = page.getByRole("button").filter({ hasText: /.+/ });
    const target = ev.winner_side === "away" ? tossButtons.nth(1) : tossButtons.nth(0);
    if (await target.isVisible().catch(() => false)) {
      await target.click();
    }
    return;
  }

  if (ev.type === "goal") {
    const btn = page.getByRole("button", { name: /\+1 GOAL|Score|Ponto/i }).nth(sideIdx);
    await btn.click();
    return;
  }

  if (ev.type === "point") {
    const ptName =
      sportType === "Basketball" && ev.points
        ? new RegExp(`^\\+${ev.points}$`)
        : /^(POINT|PONTO|Score|Ponto)$/i;
    const btn = page.getByRole("button", { name: ptName }).nth(sideIdx);
    await btn.click();
    return;
  }

  if (ev.type === "undo") {
    const btn = page.getByRole("button", { name: /^-1$/i }).nth(sideIdx);
    await btn.click();
    return;
  }

  if (ev.type === "yellow_card") {
    await page.getByRole("button", { name: /^Yellow|Amarelo$/i }).nth(sideIdx).click();
    return;
  }

  if (ev.type === "red_card") {
    await page.getByRole("button", { name: /^Red|Vermelho$/i }).nth(sideIdx).click();
    return;
  }

  if (ev.type === "corner") {
    await page.getByRole("button", { name: /\+Corner|\+Canto/i }).nth(sideIdx).click();
    return;
  }

  if (ev.type === "foul") {
    await page.getByRole("button", { name: /\+Foul|\+Falta|\+F/i }).nth(sideIdx).click();
    return;
  }

  if (ev.type === "timeout") {
    const btn = page.getByRole("button", { name: /^TO\b|Timeout/i }).nth(sideIdx);
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
    }
    return;
  }

  if (ev.type === "period_change") {
    const btn = page.getByRole("button", { name: new RegExp(ev.period.replace("ª", "[ªa]"), "i") }).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
    }
    return;
  }

  if (ev.type === "match_end") {
    const endBtn = page.getByRole("button", { name: /End Match|Terminar/i }).first();
    if (await endBtn.isVisible().catch(() => false)) {
      await endBtn.click();
      const confirmBtn = page.getByRole("button", { name: /Confirm|Confirmar|End Match|Terminar/i }).last();
      if (await confirmBtn.isVisible().catch(() => false)) {
        await confirmBtn.click();
      }
    }
  }
}

test.describe("Nightly Real-Match Scenario Replay (all 11 sports)", () => {
  test.skip(!canRunLive, "Requires staging PLAYWRIGHT_SUPABASE_URL/ANON_KEY/TEST_USER_* env vars (non-production).");

  for (const scenario of ALL_SCENARIOS) {
    test(`${scenario.sport_type}: replays ${scenario.id} end-to-end without errors @nightly`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on("pageerror", (err) => consoleErrors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });

      const { accessToken, matchId } = await signInAndCreateMatch(scenario);
      try {
        await page.goto(`/match/${matchId}/scoreboard`, { waitUntil: "networkidle" });

        for (const ev of scenario.events) {
          await replayEvent(page, scenario.sport_type, ev);
          await page.waitForTimeout(120);
        }

        // Verify Match Detail page (Timeline & Stats) loads cleanly with zero React child errors
        await page.goto(`/match/${matchId}`, { waitUntil: "networkidle" });
        const statsTab = page.getByRole("button", { name: /Stats|Estatísticas/i }).first();
        if (await statsTab.isVisible().catch(() => false)) {
          await statsTab.click();
        }

        // Guard against the Sentry React child crash
        const joinedErrors = consoleErrors.join("\n");
        expect(joinedErrors).not.toContain("Objects are not valid as a React child");
        expect(joinedErrors).not.toContain("Rendered more hooks than during the previous render");
      } finally {
        await deleteMatch(matchId, accessToken);
      }
    });
  }
});
