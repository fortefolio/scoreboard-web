import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const SUPABASE_SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

describe.skipIf(!process.env.SUPABASE_SERVICE_ROLE_KEY)(
  "Homepage Day Queries RPC (get_active_match_days)",
  () => {
    let adminClient: SupabaseClient;
    let anonClient: SupabaseClient;
    let organizerId: string;
    let pastMatchId: string;
    let pastDayKey: string;

    beforeAll(async () => {
      adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const email = `dayquery_${Date.now()}@scoreboard.local`;
      const { data: userRes } = await adminClient.auth.admin.createUser({
        email,
        password: "Password123!",
        email_confirm: true,
        user_metadata: { username: `dayq_${Date.now()}` },
      });
      organizerId = userRes.user!.id;

      // Insert an ongoing match 10 days in the past
      const pastDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      pastDate.setUTCHours(12, 0, 0, 0);
      pastDayKey = pastDate.toISOString().slice(0, 10);
      pastMatchId = crypto.randomUUID();

      const { error: insertErr } = await adminClient.from("matches").insert({
        id: pastMatchId,
        organizer_id: organizerId,
        sport_type: "Tennis",
        status: "ongoing",
        scheduled_at: pastDate.toISOString(),
        participants: [{ name: "DayQ A" }, { name: "DayQ B" }],
        scores: { current: { home: 0, away: 0 } },
      });
      if (insertErr) throw insertErr;
    });

    afterAll(async () => {
      if (pastMatchId) {
        await adminClient.from("matches").delete().eq("id", pastMatchId);
      }
      if (organizerId) {
        await adminClient.auth.admin.deleteUser(organizerId);
      }
    });

    it("executes cleanly across status filters including 'scheduled' and 'all'", async () => {
      for (const status of ["all", "scheduled", "ongoing", "completed"]) {
        const { data, error } = await anonClient.rpc("get_active_match_days", {
          p_tz: "Europe/Lisbon",
          p_sport: "all",
          p_status: status,
        });
        expect(error).toBeNull();
        expect(Array.isArray(data)).toBe(true);
      }
    });

    it("returns the actual day of a past ongoing match without crashing on Beach Volleyball filter", async () => {
      const { data, error } = await anonClient.rpc("get_active_match_days", {
        p_tz: "UTC",
        p_sport: "all",
        p_status: "ongoing",
      });
      expect(error).toBeNull();
      const keys = (data ?? []).map((r: { day_key: string }) => r.day_key);
      expect(keys).toContain(pastDayKey);

      const { error: bvError } = await anonClient.rpc("get_active_match_days", {
        p_tz: "UTC",
        p_sport: "Beach Volleyball",
        p_status: "all",
      });
      expect(bvError).toBeNull();
    });
  }
);
