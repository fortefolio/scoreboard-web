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
  "Participant Check-In & Seeding (RLS + get_tournament_participants_admin)",
  () => {
    let adminClient: SupabaseClient;
    let organizerClient: SupabaseClient;
    let strangerClient: SupabaseClient;
    let organizerId: string;
    let strangerId: string;
    let tournamentId: string;
    let p1Id: string;
    let p2Id: string;

    beforeAll(async () => {
      adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const password = "Password123!";
      const orgEmail = `checkin_org_${Date.now()}@scoreboard.local`;
      const { data: orgRes } = await adminClient.auth.admin.createUser({
        email: orgEmail,
        password,
        email_confirm: true,
        user_metadata: { username: `chkorg_${Date.now()}` },
      });
      organizerId = orgRes.user!.id;

      const strEmail = `checkin_str_${Date.now()}@scoreboard.local`;
      const { data: strRes } = await adminClient.auth.admin.createUser({
        email: strEmail,
        password,
        email_confirm: true,
        user_metadata: { username: `chkstr_${Date.now()}` },
      });
      strangerId = strRes.user!.id;

      organizerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await organizerClient.auth.signInWithPassword({ email: orgEmail, password });

      strangerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await strangerClient.auth.signInWithPassword({ email: strEmail, password });

      tournamentId = crypto.randomUUID();
      await adminClient.from("tournaments").insert({
        id: tournamentId,
        organizer_id: organizerId,
        name: "Check-In Test Open",
        sport_type: "Tennis",
        status: "pending",
        visibility: "public",
      });

      p1Id = crypto.randomUUID();
      p2Id = crypto.randomUUID();
      await adminClient.from("tournament_participants").insert([
        { id: p1Id, tournament_id: tournamentId, name: "Seed Two", seed: 2 },
        { id: p2Id, tournament_id: tournamentId, name: "Seed One", seed: 1 },
      ]);
    });

    afterAll(async () => {
      if (tournamentId) {
        await adminClient.from("tournament_participants").delete().eq("tournament_id", tournamentId);
        await adminClient.from("tournaments").delete().eq("id", tournamentId);
      }
      if (organizerId) await adminClient.auth.admin.deleteUser(organizerId);
      if (strangerId) await adminClient.auth.admin.deleteUser(strangerId);
    });

    it("lets organizer update checked_in & seed and returns ordered rows from get_tournament_participants_admin", async () => {
      const checkedInAt = new Date().toISOString();
      const { error: updateErr } = await organizerClient
        .from("tournament_participants")
        .update({ checked_in: true, checked_in_at: checkedInAt })
        .eq("id", p2Id);
      expect(updateErr).toBeNull();

      const { data, error } = await organizerClient.rpc("get_tournament_participants_admin", {
        p_tournament_id: tournamentId,
      });
      expect(error).toBeNull();
      expect(data).toHaveLength(2);
      expect(data![0].id).toBe(p2Id);
      expect(data![0].seed).toBe(1);
      expect(data![0].checked_in).toBe(true);
      expect(data![1].id).toBe(p1Id);
      expect(data![1].checked_in).toBe(false);
    });

    it("blocks non-organizers from get_tournament_participants_admin and checked_in updates", async () => {
      const { error: rpcErr } = await strangerClient.rpc("get_tournament_participants_admin", {
        p_tournament_id: tournamentId,
      });
      expect(rpcErr).not.toBeNull();

      await strangerClient
        .from("tournament_participants")
        .update({ checked_in: true })
        .eq("id", p1Id);

      const { data: verifyRow } = await adminClient
        .from("tournament_participants")
        .select("checked_in")
        .eq("id", p1Id)
        .single();
      expect(verifyRow?.checked_in).toBe(false);
    });
  }
);
