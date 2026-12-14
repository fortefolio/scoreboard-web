"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import {
  getActiveWebPushSubscription,
  isWebPushSupported,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from "@/lib/notifications/webPush";

interface BrowserPushCardProps {
  supabase: SupabaseClient;
  userId: string;
  locale: string;
}

export default function BrowserPushCard({ supabase, userId, locale }: BrowserPushCardProps) {
  const isPt = locale === "pt";
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

  const [supported, setSupported] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      const ok = isWebPushSupported();
      if (!ok) {
        if (!cancelled) {
          setSupported(false);
          setLoading(false);
        }
        return;
      }
      if (!cancelled) setSupported(true);
      try {
        const sub = await getActiveWebPushSubscription();
        if (!cancelled) setSubscribed(Boolean(sub));
      } catch {
        // Ignore if service worker isn't ready yet
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    check();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggle = async () => {
    if (!vapidPublicKey) {
      toast.error(
        isPt
          ? "Chave VAPID Web Push não configurada."
          : "Web Push VAPID key is not configured yet."
      );
      return;
    }

    setToggling(true);
    try {
      if (subscribed) {
        await unsubscribeBrowserPush(supabase, userId);
        setSubscribed(false);
        toast.success(
          isPt
            ? "Notificações do navegador desativadas."
            : "Browser push notifications disabled."
        );
      } else {
        await subscribeBrowserPush(supabase, userId, vapidPublicKey);
        setSubscribed(true);
        toast.success(
          isPt
            ? "Notificações do navegador ativadas."
            : "Browser push notifications enabled."
        );
      }
    } catch (err: any) {
      toast.error(err?.message || (isPt ? "Erro ao atualizar notificações." : "Failed to update browser push."));
    } finally {
      setToggling(false);
    }
  };

  if (!supported && !loading) return null;

  return (
    <div className="mb-6 p-4 rounded-xl bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold text-text-primary">
            {isPt ? "Notificações Push no Navegador" : "Browser Push Notifications"}
          </p>
          {subscribed && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {isPt ? "Ativo" : "Active"}
            </span>
          )}
        </div>
        <p className="text-[11px] text-text-muted mt-0.5">
          {!vapidPublicKey
            ? isPt
              ? "Requer configuração da chave pública VAPID para ativar alertas em segundo plano."
              : "Requires VAPID public key configuration to enable background browser alerts."
            : isPt
            ? "Recebe alertas de início de jogo e resultados diretamente neste navegador."
            : "Receive match start and score alerts directly in this browser."}
        </p>
      </div>

      <button
        type="button"
        onClick={handleToggle}
        disabled={loading || toggling || !vapidPublicKey}
        className="px-3.5 py-2 rounded-lg text-xs font-medium bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-text-primary transition-colors cursor-pointer disabled:opacity-40 shrink-0"
      >
        {toggling
          ? isPt ? "A guardar..." : "Updating..."
          : subscribed
          ? isPt ? "Desativar" : "Disable"
          : isPt ? "Ativar no navegador" : "Enable in browser"}
      </button>
    </div>
  );
}
