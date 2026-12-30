"use client";

import { useEffect, useState } from "react";
import { subscribeQueueChanges, flushOfflineQueue } from "@/lib/offline/offlineQueue";
import { supabase } from "@/lib/supabase";
import { useTranslation } from "@/lib/i18n";

export default function OfflineSyncBadge({ matchId }: { matchId?: string }) {
  const { locale } = useTranslation();
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const unsub = subscribeQueueChanges((count) => {
      setPendingCount(count);
    });
    return unsub;
  }, []);

  if (pendingCount === 0) return null;

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await flushOfflineQueue(supabase, matchId);
    } finally {
      setSyncing(false);
    }
  };

  const label = syncing
    ? locale === "pt"
      ? "A sincronizar..."
      : locale === "es"
      ? "Sincronizando..."
      : "Syncing..."
    : locale === "pt"
    ? `${pendingCount} ${pendingCount === 1 ? "evento pendente" : "eventos pendentes"}`
    : locale === "es"
    ? `${pendingCount} ${pendingCount === 1 ? "evento pendiente" : "eventos pendientes"}`
    : `${pendingCount} ${pendingCount === 1 ? "pending update" : "pending updates"}`;

  const title =
    locale === "pt"
      ? "Clique para forçar sincronização"
      : locale === "es"
      ? "Haz clic para sincronizar ahora"
      : "Click to sync now";

  return (
    <button
      onClick={handleManualSync}
      className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-400 hover:bg-amber-500/25 transition-colors cursor-pointer tabular-nums"
      title={title}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
      {label}
    </button>
  );
}
