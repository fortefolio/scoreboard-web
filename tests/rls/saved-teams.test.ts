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
  "Saved Teams (RLS + CRUD)",
  () => {
    let adminClient: SupabaseClient;
    let ownerClient: SupabaseClient;
    let otherClient: SupabaseClient;
    let ownerId: string;
    let otherId: string;
    let teamId: string;

    beforeAll(async () => {
      adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const password = "Password123!";
      const ownerEmail = `saved_owner_${Date.now()}@scoreboard.local`;
      const { data: ownerRes } = await adminClient.auth.admin.createUser({
        email: ownerEmail,
        password,
        email_confirm: true,
        user_metadata: { username: `stowner_${Date.now()}` },
      });
      ownerId = ownerRes.user!.id;

      const otherEmail = `saved_other_${Date.now()}@scoreboard.local`;
      const { data: otherRes } = await adminClient.auth.admin.createUser({
        email: otherEmail,
        password,
        email_confirm: true,
        user_metadata: { username: `stother_${Date.now()}` },
      });
      otherId = otherRes.user!.id;

      ownerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await ownerClient.auth.signInWithPassword({ email: ownerEmail, password });

      otherClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await otherClient.auth.signInWithPassword({ email: otherEmail, password });
    });

    afterAll(async () => {
      if (teamId) await adminClient.from("saved_teams").delete().eq("id", teamId);
      if (ownerId) await adminClient.auth.admin.deleteUser(ownerId);
      if (otherId) await adminClient.auth.admin.deleteUser(otherId);
    });

    it("lets owner create/read/update saved_teams and blocks other users via RLS", async () => {
      teamId = crypto.randomUUID();
      const { data: inserted, error: insertErr } = await ownerClient
        .from("saved_teams")
        .insert({
          id: teamId,
          owner_id: ownerId,
          name: "Lisbon Lions",
          sport_type: "Football",
          players: [{ name: "Rafa", number: "27" }],
        })
        .select("*")
        .single();

      expect(insertErr).toBeNull();
      expect(inserted?.name).toBe("Lisbon Lions");

      const { data: otherRead } = await otherClient
        .from("saved_teams")
        .select("id")
        .eq("id", teamId);
      expect(otherRead).toEqual([]);

      await otherClient
        .from("saved_teams")
        .update({ name: "Hijacked" })
        .eq("id", teamId);

      const { data: verifyRow } = await ownerClient
        .from("saved_teams")
        .select("name")
        .eq("id", teamId)
        .single();
      expect(verifyRow?.name).toBe("Lisbon Lions");
    });
  }
);
