"use client";

import { useEffect, useState, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import OfflineSyncBadge from "@/components/OfflineSyncBadge";
import { initOfflineNetworkSync } from "@/lib/offline/offlineQueue";
import TennisScoreboard from "./TennisScoreboard";
import VolleyballScoreboard from "./VolleyballScoreboard";
import FootballScoreboard from "./FootballScoreboard";
import BasketballScoreboard from "./BasketballScoreboard";
import MatchAtmosphereBackground from "@/components/match/MatchAtmosphereBackground";
import StreamOverlayModal from "@/components/match/StreamOverlayModal";
import { getDefaultTournamentRules, isGoalBasedSport, isRacketGameSport } from "@/lib/sports";
import { ScoreboardProvider } from "@/components/scoreboard/ScoreboardLayout";

function ScoreboardContent() {
  const { matchId } = useParams();
  const router = useRouter();
  const { user: authUser, supabase: authSupabase } = useAuth();
  const activeSupabase = authSupabase || supabase;
  const [match, setMatch] = useState<any>(null);
  const [rules, setRules] = useState<any>(null);
  const [isPro, setIsPro] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isStreamModalOpen, setIsStreamModalOpen] = useState(false);

  const matchIdStr = (Array.isArray(matchId) ? matchId[0] : matchId) || "";

  const canEdit = Boolean(
    authUser?.id &&
      match &&
      ((authUser.id === match.umpire_id && match.umpire_invite_status === "accepted") ||
        authUser.id === match.organizer_id ||
        authUser.id === match.tournaments?.organizer_id)
  );

  useEffect(() => {
    if (!authUser?.id) {
      setIsPro(false);
      return;
    }
    let cancelled = false;
    activeSupabase
      .from("users")
      .select("subscription_tier")
      .eq("id", authUser.id)
      .single()
      .then(({ data }) => {
        if (!cancelled) setIsPro(data?.subscription_tier === "pro");
      });
    return () => {
      cancelled = true;
    };
  }, [authUser?.id, activeSupabase]);

  useEffect(() => {
    let cancelled = false;
    const fetchAll = async () => {
      const { data: mData, error: mError } = await activeSupabase
        .from("matches")
        .select("*, tournaments(*)")
        .eq("id", matchIdStr)
        .single();
      
      if (cancelled) return;

      if (mError || !mData) {
        setLoadFailed(true);
        return;
      }

      setMatch(mData);
        
        // Resolve Rules Hierarchy
        const baseDefaults = {
          point_cap: null,
          ...getDefaultTournamentRules(mData.sport_type),
        };

        let resolvedRules;
        if (mData.tournament_id) {
          const tournamentSettings = mData.tournaments?.settings || {};
          const roundOverrides = tournamentSettings.overrides?.[mData.round_number] || {};
          const tournamentDefault = tournamentSettings.default || {};
          resolvedRules = { ...baseDefaults, ...tournamentDefault, ...roundOverrides };
        } else {
          resolvedRules = { ...baseDefaults, ...(mData.settings || {}) };
        }
        setRules(resolvedRules);
    };
    fetchAll();

    const unsubSync = initOfflineNetworkSync(activeSupabase);

    let channel: any = null;
    try {
      channel = activeSupabase
        .channel(`match:${matchIdStr}`)
        .on("broadcast", { event: "score_update" }, (response: any) => {
          const payload = response?.payload;
          if (payload?.match_id === matchIdStr && payload.scores) {
            setMatch((prev: any) => ({
              ...prev,
              scores: payload.scores ?? prev?.scores,
              status: payload.status ?? prev?.status,
            }));
          }
        })
        .on("broadcast", { event: "SCORE_UPDATED" }, (response: any) => {
          const payload = response?.payload;
          if (payload?.match_id === matchIdStr && payload.scores) {
            setMatch((prev: any) => ({
              ...prev,
              scores: payload.scores ?? prev?.scores,
              status: payload.status ?? prev?.status,
            }));
          }
        });

      channel.subscribe();
    } catch (err) {
      console.warn('[ScoreboardPage] Realtime unavailable:', err);
    }

    return () => {
      cancelled = true;
      unsubSync();
      if (channel) {
        try { activeSupabase.removeChannel(channel); } catch {}
      }
    };
  }, [matchIdStr, activeSupabase, authUser?.id]);

  useEffect(() => {
    if (!authUser?.id) {
      setIsPro(false);
      return;
    }
    let cancelled = false;
    activeSupabase
      .from("users")
      .select("subscription_tier")
      .eq("id", authUser.id)
      .single()
      .then(({ data }) => {
        if (!cancelled) setIsPro(data?.subscription_tier === "pro");
      });
    return () => {
      cancelled = true;
    };
  }, [authUser?.id, activeSupabase]);

  useEffect(() => {
    if (match?.status === 'completed') {
      toast.success("✅ Match Completed!");
      const backTab = match.group_label ? 'group_matches' : 'bracket';
      const redirectPath = match.tournament_id 
        ? `/tournament/${match.tournament_id}?tab=${backTab}`
        : `/match/${matchIdStr}`;
      router.push(redirectPath);
    }
  }, [match?.status, match?.tournament_id, match?.group_label, matchIdStr, router]);

  if (loadFailed) {
    return (
      <div className="min-h-screen bg-background text-text-primary flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-2xl border border-outline-variant bg-surface-container p-6 text-center space-y-4">
          <h1 className="text-lg font-bold">Match not found</h1>
          <p className="text-xs text-text-secondary">
            This match may have been deleted or the link is invalid.
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="px-4 py-2 rounded-lg bg-text-primary text-surface-container-lowest text-xs font-semibold hover:bg-white transition-colors cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (!match || !rules) return <div className="p-10 text-white bg-gray-950 min-h-screen text-center">Loading...</div>;

  return (
    <div
      className="fixed inset-0 z-40 h-dvh bg-background text-on-background p-4 md:p-6 compact:p-2 flex flex-col items-center overflow-y-auto [@media(max-height:850px)]:overflow-hidden compact:overflow-hidden"
    >
      <MatchAtmosphereBackground
        sportType={match.sport_type}
        mode={canEdit ? "umpire" : "spectator"}
      />
      <div className="w-full max-w-5xl mb-6 compact:hidden flex items-center justify-between relative z-10 shrink-0">
        <button 
          onClick={() => router.push(`/match/${matchIdStr}`)}
          className="text-text-muted hover:text-text-primary text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          Match Overview
        </button>
        <div className="flex items-center gap-2 md:gap-3">
          <button
            onClick={() => setIsStreamModalOpen(true)}
            className="px-2.5 md:px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-text-secondary hover:text-text-primary border border-outline-variant text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            title="OBS / vMix Overlay"
          >
            <span className="material-symbols-outlined text-[16px]">podcasts</span>
            <span className="hidden sm:inline">OBS Overlay</span>
          </button>
          <OfflineSyncBadge matchId={matchIdStr} />
        </div>
      </div>

      <ScoreboardProvider
        onBack={() => router.push(`/match/${matchIdStr}`)}
        onOpenObs={() => setIsStreamModalOpen(true)}
      >
        <div className="w-full max-w-5xl relative z-10 flex flex-col items-center flex-1 min-h-0">
          {match.sport_type === 'Basketball' && (
            <BasketballScoreboard 
              matchData={match} 
              canEdit={canEdit} 
              rules={rules}
              isPro={isPro}
            />
          )}

          {isGoalBasedSport(match.sport_type) && (
            <FootballScoreboard
              matchData={match}
              canEdit={canEdit}
              supabaseClient={activeSupabase}
              halfMinutes={
                rules?.half_minutes ??
                match?.settings?.half_minutes ??
                (match.sport_type === "Futsal"
                  ? 20
                  : match.sport_type === "Ultimate Frisbee"
                  ? 50
                  : 45)
              }
              extraTimeMinutes={rules?.extra_time_minutes ?? match?.settings?.extra_time_minutes ?? 15}
              tieBreaker={rules?.tie_breaker ?? match?.settings?.tie_breaker ?? "none"}
              isPro={isPro}
            />
          )}

          {isRacketGameSport(match.sport_type) && (
            <TennisScoreboard
              matchData={match}
              rules={rules}
              canEdit={canEdit}
              isPro={isPro}
            />
          )}

          {match.sport_type !== "Basketball" &&
            !isGoalBasedSport(match.sport_type) &&
            !isRacketGameSport(match.sport_type) && (
            <VolleyballScoreboard
              matchData={match}
              rules={rules}
              canEdit={canEdit}
              isPro={isPro}
            />
          )}
        </div>
      </ScoreboardProvider>

      <StreamOverlayModal
        isOpen={isStreamModalOpen}
        onClose={() => setIsStreamModalOpen(false)}
        matchId={matchIdStr}
      />
    </div>
  );
}

export default function UmpireMatchPage() {
  return (
    <Suspense fallback={<div className="p-10 text-white bg-gray-950 min-h-screen text-center">Loading Scoreboard...</div>}>
      <ScoreboardContent />
    </Suspense>
  );
}
