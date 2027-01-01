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

async function replayEvent(
  page: Page,
  sportType: string,
  ev: ScenarioEvent,
  teamNames: [string, string]
) {
  const sideIdx = "side" in ev && ev.side === "away" ? 1 : 0;

  if (ev.type === "toss") {
    const dialog = page.getByRole("dialog");
    const visible = await dialog.waitFor({ state: "visible", timeout: 5_000 }).then(() => true).catch(() => false);
    if (visible) {
      const winnerName = teamNames[ev.winner_side === "away" ? 1 : 0];
      const target = dialog.getByRole("button", { name: winnerName }).first();
      await target.waitFor({ state: "visible", timeout: 3_000 });
      await target.click();
    }
    return;
  }

  if (ev.type === "clock_start") {
    const startBtn = page.getByRole("button", { name: /play_arrow\s*Start|Start|Iniciar/i }).first();
    if (await startBtn.isVisible().catch(() => false)) {
      await startBtn.click();
    }
    return;
  }

  if (ev.type === "clock_stop") {
    const pauseBtn = page.getByRole("button", { name: /pause\s*Pause|Pause|Pausar/i }).first();
    if (await pauseBtn.isVisible().catch(() => false)) {
      await pauseBtn.click();
    }
    return;
  }

  if (ev.type === "goal") {
    const btn = page.getByRole("button", { name: /\+1 GOAL|Score|Ponto/i }).nth(sideIdx);
    await btn.click();
    if (ev.scorer) {
      await tryAttributePlayer(page, ev.scorer, ev.assist);
    }
    return;
  }

  if (ev.type === "point") {
    const ptName =
      sportType === "Basketball" && ev.points
        ? new RegExp(`^\\+${ev.points}$`)
        : /^(POINT|PONTO|Score|Ponto)$/i;
    const btn = page.getByRole("button", { name: ptName }).nth(sideIdx);
    await btn.click();
    if (ev.scorer) {
      await tryAttributePlayer(page, ev.scorer, ev.assist);
    }
    return;
  }

  if (ev.type === "undo") {
    const btn = page.getByRole("button", { name: /^-1$/i }).nth(sideIdx);
    await btn.click();
    return;
  }

  if (ev.type === "yellow_card") {
    await page.getByRole("button", { name: /^Yellow|Amarelo$/i }).nth(sideIdx).click();
    if (ev.player) {
      await tryAttributePlayer(page, ev.player);
    }
    return;
  }

  if (ev.type === "red_card") {
    await page.getByRole("button", { name: /^Red|Vermelho$/i }).nth(sideIdx).click();
    if (ev.player) {
      await tryAttributePlayer(page, ev.player);
    }
    return;
  }

  if (ev.type === "corner") {
    await page.getByRole("button", { name: /\+Corner|\+Canto/i }).nth(sideIdx).click();
    return;
  }

  if (ev.type === "foul") {
    await page.getByRole("button", { name: /^\+?\s*Foul\b|^\+?\s*Falta\b|^\+F$/i }).nth(sideIdx).click();
    return;
  }

  if (ev.type === "turnover") {
    const btn = page.getByRole("button", { name: /\+ Turnover|\+TO/i }).nth(sideIdx);
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
    }
    return;
  }

  if (ev.type === "timeout") {
    const btn = page.getByRole("button", { name: /^TO\b|Timeout/i }).nth(sideIdx);
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
    }
    return;
  }

  if (ev.type === "substitution") {
    const subBtn = page.getByRole("button", { name: /\bSub\b/i }).first();
    if (await subBtn.isVisible().catch(() => false)) {
      await subBtn.click();
      const teamTab = page.getByRole("button", { name: teamNames[sideIdx] }).last();
      if (await teamTab.isVisible({ timeout: 2_000 }).catch(() => false)) {
        await teamTab.click();
      }
      const outBtn = page.getByRole("button", { name: new RegExp(ev.player_out.split(" ").pop() || ev.player_out, "i") }).first();
      if (await outBtn.isVisible({ timeout: 2_000 }).catch(() => false)) await outBtn.click();
      const inBtn = page.getByRole("button", { name: new RegExp(ev.player_in.split(" ").pop() || ev.player_in, "i") }).first();
      if (await inBtn.isVisible({ timeout: 2_000 }).catch(() => false)) await inBtn.click();
      const confirmBtn = page.getByRole("button", { name: /Confirm|Confirmar|Log Sub/i }).last();
      if (await confirmBtn.isEnabled({ timeout: 2_000 }).catch(() => false)) {
        await confirmBtn.click();
      } else {
        const closeBtn = page.getByRole("button", { name: /Close modal|Cancel/i }).first();
        if (await closeBtn.isVisible().catch(() => false)) await closeBtn.click();
      }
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

async function tryAttributePlayer(page: Page, primaryName: string, assistName?: string) {
  const shortPrimary = primaryName.split(" ").pop() || primaryName;
  const primaryChip = page.getByRole("button", { name: new RegExp(shortPrimary, "i") }).first();
  if (await primaryChip.isVisible({ timeout: 500 }).catch(() => false)) {
    await primaryChip.click();
    if (assistName) {
      const shortAssist = assistName.split(" ").pop() || assistName;
      const assistChip = page.getByRole("button", { name: new RegExp(shortAssist, "i") }).first();
      if (await assistChip.isVisible({ timeout: 500 }).catch(() => false)) {
        await assistChip.click();
        return;
      }
    }
    const saveBtn = page.getByRole("button", { name: /^Save|Guardar$/i }).first();
    if (await saveBtn.isVisible({ timeout: 300 }).catch(() => false)) {
      await saveBtn.click();
    }
  }
}

test.describe("Nightly Real-Match Scenario Replay (all 11 sports)", () => {
  test.skip(!canRunLive, "Requires staging PLAYWRIGHT_SUPABASE_URL/ANON_KEY/TEST_USER_* env vars (non-production).");

  for (const scenario of ALL_SCENARIOS) {
    test(`${scenario.sport_type}: replays ${scenario.id} end-to-end without errors @nightly`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "chromium", "Full 11-sport replay runs once on desktop chromium.");
      test.setTimeout(60_000);
      const consoleErrors: string[] = [];
      page.on("pageerror", (err) => consoleErrors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });

      const { accessToken, userId, matchId } = await signInAndCreateMatch(scenario);
      try {
        // Subscribe the test user to the match so notification history triggers fire
        await fetch(`${SUPABASE_URL}/rest/v1/follows`, {
          method: "POST",
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
            Prefer: "resolution=ignore-duplicates",
          },
          body: JSON.stringify({
            user_id: userId,
            entity_type: "match",
            entity_id: matchId,
          }),
        }).catch(() => {});

        await page.goto(`/?auth=login&next=${encodeURIComponent(`/match/${matchId}/scoreboard`)}`, {
          waitUntil: "domcontentloaded",
        });
        const emailInput = page.getByPlaceholder(/enter your email/i);
        if (await emailInput.waitFor({ state: "visible", timeout: 5_000 }).then(() => true).catch(() => false)) {
          await emailInput.fill(TEST_EMAIL);
          await page.getByPlaceholder(/enter your password/i).fill(TEST_PASSWORD);
          await page.getByRole("button", { name: /^log in$|^sign in$/i }).last().click();
          await page.waitForURL(new RegExp(`/match/${matchId}/scoreboard`), { timeout: 15_000 });
        } else {
          await page.goto(`/match/${matchId}/scoreboard`, { waitUntil: "domcontentloaded" });
        }

        const teamNames: [string, string] = [
          scenario.participants[0].name,
          scenario.participants[1].name,
        ];
        for (const ev of scenario.events) {
          await replayEvent(page, scenario.sport_type, ev, teamNames);
          await page.waitForTimeout(120);
        }

        // Verify Match Detail page (Timeline & Stats) loads cleanly with zero React child errors
        await page.goto(`/match/${matchId}`, { waitUntil: "domcontentloaded" });
        const statsTab = page.getByRole("button", { name: /Stats|Estatísticas/i }).first();
        if (await statsTab.isVisible().catch(() => false)) {
          await statsTab.click();
        }

        // Guard against the Sentry React child & hooks crashes
        const joinedErrors = consoleErrors.join("\n");
        expect(joinedErrors).not.toContain("Objects are not valid as a React child");
        expect(joinedErrors).not.toContain("Rendered more hooks than during the previous render");

        // Verify persisted match score & stats match scenario expectations
        const matchRes = await fetch(
          `${SUPABASE_URL}/rest/v1/matches?id=eq.${matchId}&select=scores,status`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );
        if (matchRes.ok) {
          const rows = (await matchRes.json()) as Array<{ scores?: any; status?: string }>;
          const scores = rows[0]?.scores;
          expect(scores).toBeTruthy();
          // Tennis/Padel track 0/15/30/40 points (not games in scores.current);
          // Pickleball uses side-out scoring (only the serving side scores a point).
          const isNumericCurrentScore =
            scenario.sport_type !== "Tennis" &&
            scenario.sport_type !== "Padel" &&
            scenario.sport_type !== "Pickleball";
          if (isNumericCurrentScore && scores?.current) {
            expect(Number(scores.current.home ?? 0)).toBe(scenario.expected.final_score.home);
            expect(Number(scores.current.away ?? 0)).toBe(scenario.expected.final_score.away);
          }
          const fb = scores?.football;
          if (fb && scenario.expected.stats) {
            if (scenario.expected.stats.yellow_cards && fb.yellow_cards) {
              expect(fb.yellow_cards).toEqual(scenario.expected.stats.yellow_cards);
            }
            if (scenario.expected.stats.red_cards && fb.red_cards) {
              expect(fb.red_cards).toEqual(scenario.expected.stats.red_cards);
            }
            if (scenario.expected.stats.corners && fb.corners) {
              expect(fb.corners).toEqual(scenario.expected.stats.corners);
            }
            if (scenario.expected.stats.fouls && fb.fouls) {
              expect(fb.fouls).toEqual(scenario.expected.stats.fouls);
            }
          }
        }

        // Verify persisted notifications have no duplicate goals and no stale "Score: X - Y" lines
        const notifRes = await fetch(
          `${SUPABASE_URL}/rest/v1/notifications?user_id=eq.${userId}&data->>match_id=eq.${matchId}&select=data`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );
        if (notifRes.ok) {
          const notifRows = (await notifRes.json()) as Array<{ data?: { history?: string[] } }>;
          for (const row of notifRows) {
            const history = Array.isArray(row.data?.history) ? row.data.history : [];
            if (scenario.expected.notifications.no_stale_score_lines) {
              expect(history.some((line) => /\bScore:\s*\d+\s*[-–]\s*\d+/i.test(line))).toBe(false);
            }
            if (scenario.expected.notifications.no_duplicate_goals) {
              const goalLines = history.filter((line) => /goal|golo|gol\b/i.test(line));
              expect(new Set(goalLines).size).toBe(goalLines.length);
            }
          }
        }
      } finally {
        await fetch(
          `${SUPABASE_URL}/rest/v1/follows?user_id=eq.${userId}&entity_type=eq.match&entity_id=eq.${matchId}`,
          {
            method: "DELETE",
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${accessToken}`,
            },
          }
        ).catch(() => {});
        await deleteMatch(matchId, accessToken);
      }
    });
  }
});
