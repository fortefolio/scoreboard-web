"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";

export function useBlockedUsers() {
  const { user } = useAuth();
  const userId = user?.id;
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId) {
      setBlockedIds([]);
      return;
    }
    setLoading(true);
    try {
      const query = supabase
        .from("blocked_users")
        ?.select?.("blocked_id")
        ?.eq?.("blocker_id", userId);
      if (!query) return;
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        setBlockedIds(data.map((row) => row.blocked_id as string));
      }
    } catch {
      // Ignore query failures (e.g., offline or unmocked table in unit tests)
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const isBlocked = useCallback(
    (targetUserId?: string | null) =>
      Boolean(targetUserId && blockedIds.includes(targetUserId)),
    [blockedIds]
  );

  const blockUser = useCallback(
    async (targetUserId: string): Promise<{ error: Error | null }> => {
      if (!userId || !targetUserId || targetUserId === userId) {
        return { error: null };
      }
      const { error } = await supabase
        .from("blocked_users")
        .upsert(
          { blocker_id: userId, blocked_id: targetUserId },
          { onConflict: "blocker_id,blocked_id" }
        );
      if (!error) {
        setBlockedIds((prev) =>
          prev.includes(targetUserId) ? prev : [...prev, targetUserId]
        );
      }
      return { error: error as Error | null };
    },
    [userId]
  );

  const unblockUser = useCallback(
    async (targetUserId: string): Promise<{ error: Error | null }> => {
      if (!userId || !targetUserId) {
        return { error: null };
      }
      const { error } = await supabase
        .from("blocked_users")
        .delete()
        .eq("blocker_id", userId)
        .eq("blocked_id", targetUserId);
      if (!error) {
        setBlockedIds((prev) => prev.filter((id) => id !== targetUserId));
      }
      return { error: error as Error | null };
    },
    [userId]
  );

  return {
    blockedIds,
    loading,
    isBlocked,
    blockUser,
    unblockUser,
    refresh,
  };
}
