import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

describe.skipIf(!process.env.SUPABASE_SERVICE_ROLE_KEY)(
  "Overlay Storage Bucket & Location Columns",
  () => {
    let adminClient: SupabaseClient;
    let organizerId: string;
    let tournamentId: string;
    let matchId: string;

    beforeAll(async () => {
      adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const email = `loc_test_${Date.now()}@scoreboard.local`;
      const { data: userRes } = await adminClient.auth.admin.createUser({
        email,
        password: "Password123!",
        email_confirm: true,
        user_metadata: { username: `loctest_${Date.now()}` },
      });
      organizerId = userRes.user!.id;
    });

    afterAll(async () => {
      if (matchId) await adminClient.from("matches").delete().eq("id", matchId);
      if (tournamentId) await adminClient.from("tournaments").delete().eq("id", tournamentId);
      if (organizerId) await adminClient.auth.admin.deleteUser(organizerId);
    });

    it("configures overlay-assets bucket with 512KB limit and no SVG", async () => {
      const { data: bucket, error } = await adminClient.storage.getBucket("overlay-assets");
      expect(error).toBeNull();
      expect(bucket?.public).toBe(true);
      expect(bucket?.file_size_limit).toBe(524288);
      expect(bucket?.allowed_mime_types).toEqual(
        expect.arrayContaining(["image/png", "image/webp", "image/jpeg"])
      );
      expect(bucket?.allowed_mime_types).not.toContain("image/svg+xml");
    });

    it("stores and queries location_city and location_country on tournaments and matches", async () => {
      tournamentId = crypto.randomUUID();
      const { data: tRow, error: tErr } = await adminClient
        .from("tournaments")
        .insert({
          id: tournamentId,
          organizer_id: organizerId,
          name: "Lisboa Location Open",
          sport_type: "Padel",
          status: "pending",
          visibility: "public",
          location_city: "Lisboa",
          location_country: "Portugal",
        })
        .select("id, location_city, location_country")
        .single();

      expect(tErr).toBeNull();
      expect(tRow?.location_city).toBe("Lisboa");
      expect(tRow?.location_country).toBe("Portugal");

      matchId = crypto.randomUUID();
      const { data: mRow, error: mErr } = await adminClient
        .from("matches")
        .insert({
          id: matchId,
          organizer_id: organizerId,
          tournament_id: tournamentId,
          sport_type: "Padel",
          status: "scheduled",
          participants: [{ name: "Pair 1" }, { name: "Pair 2" }],
          scores: { current: { home: 0, away: 0 } },
          location_city: "Lisboa",
          location_country: "Portugal",
        })
        .select("id, location_city, location_country")
        .single();

      expect(mErr).toBeNull();
      expect(mRow?.location_city).toBe("Lisboa");
      expect(mRow?.location_country).toBe("Portugal");
    });
  }
);
