"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { playSound } from "@/lib/feedback/sound";
import {
  ScoreboardHeader,
  ScoreboardMainCard,
  ScoreboardSummaryCard,
  ScoreboardFinalizeButton,
  ScoreboardActionButton,
  ScoreboardTeamColumn,
} from "@/components/scoreboard/ScoreboardLayout";
import { recordMatchEventAtomic } from "@/lib/scoring/atomicScoring";
import ConfirmationModal from "@/components/ConfirmationModal";
import { useTranslation, getSportTranslation } from "@/lib/i18n";
import { getDefaultTournamentRules } from "@/lib/sports";
import { calculateVolleyballScore, type VolleyballScoresState } from "@/lib/scoring/volleyball-engine";
import { SubstitutionModal } from "@/components/scoreboard/ScoreAttributionBar";
import type { RosterPlayer, SetSubstitutionEntry } from "@/lib/rosters/roster";

export default function VolleyballScoreboard({ 
  matchData, 
  rules, 
  canEdit,
  isPro = false,
}: { 
  matchData: any; 
  rules?: any;
  canEdit: boolean;
  isPro?: boolean;
}) {
  const { t, translations, locale } = useTranslation();
  const isBeachVolleyball = matchData?.sport_type === "Beach Volleyball";
  const isIndoorVolleyball = matchData?.sport_type === "Volleyball";
  const isBadminton = matchData?.sport_type === "Badminton";
  const isTableTennis = matchData?.sport_type === "Table Tennis";
  const isPickleball = matchData?.sport_type === "Pickleball";
  const defaultTimeouts = isBeachVolleyball || isTableTennis ? 1 : 2;
  const sportDefaults = getDefaultTournamentRules(matchData?.sport_type || "Volleyball");
  const defaultMaxSets = rules?.max_sets || sportDefaults.max_sets || 5;
  const defaultPointsPerSet = rules?.points_per_set || sportDefaults.points_per_set || 25;
  const defaultDecidingPoints = rules?.deciding_set_points || sportDefaults.deciding_set_points || 15;
  const pointCap = rules?.point_cap ?? sportDefaults.point_cap ?? null;

  // Scoring State
  const [currentPoints, setCurrentPoints] = useState({ home: 0, away: 0 });
  const [setsWon, setSetsWon] = useState({ home: 0, away: 0 });
  const [setHistory, setSetHistory] = useState<{ home: number; away: number }[]>([]);
  const [serverIdx, setServerIdx] = useState<number | null>(matchData?.scores?.serving_index ?? null);
  const [serverNumber, setServerNumber] = useState<1 | 2 | undefined>(matchData?.scores?.server_number);
  const [timeouts, setTimeouts] = useState({
    home: matchData?.scores?.volleyball?.timeouts?.home ?? defaultTimeouts,
    away: matchData?.scores?.volleyball?.timeouts?.away ?? defaultTimeouts,
  });
  const [undoStack, setUndoStack] = useState<any[]>([]);
  const [techTimeoutAlert, setTechTimeoutAlert] = useState(false);
  const [changeEndsAlert, setChangeEndsAlert] = useState(false);
  const [isTossing, setIsTossing] = useState(false);
  const [isFinalizeModalOpen, setIsFinalizeModalOpen] = useState(false);
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [sidesSwapped, setSidesSwapped] = useState(false);
  const writeQueueRef = useRef<Promise<any>>(Promise.resolve());
  const pendingWritesRef = useRef(0);
  const [rosters] = useState<[RosterPlayer[], RosterPlayer[]]>([
    (matchData?.participants?.[0]?.players as RosterPlayer[]) || [],
    (matchData?.participants?.[1]?.players as RosterPlayer[]) || [],
  ]);
  const [setSubsHistory, setSetSubsHistory] = useState<
    Record<number, { home: SetSubstitutionEntry[]; away: SetSubstitutionEntry[] }>
  >(matchData?.scores?.volleyball?.set_subs || {});
  const [detailedStatsEnabled, setDetailedStatsEnabled] = useState(false);
  const [lastScoresSnapshot, setLastScoresSnapshot] = useState<any>(null);
  const [pendingStatTag, setPendingStatTag] = useState<{
    teamName: string;
    scoreLabel: string;
    setAdvanced: boolean;
  } | null>(null);

  const isVolleySport = !isBadminton && !isTableTennis && !isPickleball;
  const statTagOptions = isVolleySport
    ? [
        { key: "Spike", label: locale === "pt" ? "Ataque" : "Spike" },
        { key: "Block", label: locale === "pt" ? "Bloco" : "Block" },
        { key: "Ace", label: locale === "pt" ? "Ás" : "Ace" },
        { key: "Opp. Error", label: locale === "pt" ? "Erro Adv." : "Opp. Error" },
      ]
    : [
        { key: "Winner", label: "Winner" },
        { key: "Ace", label: locale === "pt" ? "Ás" : "Ace" },
        { key: "Forced Error", label: locale === "pt" ? "Erro Forçado" : "Forced Error" },
        { key: "Unforced Error", label: locale === "pt" ? "Erro Não Forçado" : "Unforced Error" },
      ];

  const teamHome = matchData?.participants?.[0]?.name || "Equipa A";
  const teamAway = matchData?.participants?.[1]?.name || "Equipa B";

  // Sync state when matchData updates via real-time (skip stale echoes while local writes are in flight)
  useEffect(() => {
    if (pendingWritesRef.current > 0) return;
    if (matchData?.scores) {
      setCurrentPoints({
        home: matchData.scores.current?.home ?? 0,
        away: matchData.scores.current?.away ?? 0,
      });

      const rawSets =
        (Array.isArray(matchData.scores.sets) && matchData.scores.sets.length > 0
          ? matchData.scores.sets
          : null) ||
        matchData.scores.volleyball?.sets ||
        matchData.scores.set_scores ||
        [];
      const formattedSets = rawSets.map((s: any) => ({
        ...s,
        home: s.team1 ?? s.home ?? 0,
        away: s.team2 ?? s.away ?? 0,
      }));
      setSetHistory(formattedSets);

      // Count sets won
      let hWins = 0;
      let aWins = 0;
      formattedSets.forEach((s: any) => {
        if (s.home > s.away) hWins++;
        else if (s.away > s.home) aWins++;
      });
      setSetsWon({ home: hWins, away: aWins });

      setServerIdx(matchData.scores.serving_index ?? null);
      setServerNumber(matchData.scores.server_number);
      if (matchData.scores.volleyball?.timeouts) {
        setTimeouts(matchData.scores.volleyball.timeouts);
      }
      setTechTimeoutAlert(Boolean(matchData.scores.volleyball?.technical_timeout));
      setChangeEndsAlert(Boolean(matchData.scores.volleyball?.change_ends));
    }
  }, [matchData?.scores]);

  const handleToss = async (selectedIdx: number) => {
    if (!canEdit) return;
    setServerIdx(selectedIdx);
    setIsTossing(true);
    
    const { error } = await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      eventData: { type: "start_scoreboard", initial_server_index: selectedIdx },
    });
    
    if (error) {
      console.error("Error setting server:", error);
      toast.error("Erro ao selecionar servidor");
    } else {
      toast.success(`Serviço inicial: ${selectedIdx === 0 ? teamHome : teamAway}`);
    }
    setIsTossing(false);
  };

  const handlePoint = async (side: "home" | "away") => {
    if (!canEdit) return;
    playSound("tap");

    if (serverIdx === null) {
      toast.error("Por favor seleciona quem começa a servir!");
      return;
    }

    const prevSnapshot = {
      ...(matchData?.scores || {}),
      current: { ...currentPoints },
      sets: setHistory,
      set_scores: setHistory,
      current_set: setHistory.length + 1,
      serving_index: serverIdx as 0 | 1,
      ...(serverNumber !== undefined ? { server_number: serverNumber } : {}),
      volleyball: {
        ...(matchData?.scores?.volleyball || {}),
        timeouts: { ...timeouts },
      },
    };
    setUndoStack((prev) => [...prev.slice(-29), prevSnapshot]);

    const nextEngineState = calculateVolleyballScore(
      prevSnapshot as VolleyballScoresState,
      side,
      {
        sport_type: matchData?.sport_type,
        max_sets: defaultMaxSets,
        points_per_set: defaultPointsPerSet,
        deciding_set_points: defaultDecidingPoints,
        point_cap: pointCap,
        scoring_mode: rules?.scoring_mode,
        is_doubles: rules?.is_doubles,
      }
    );

    const setAdvanced = nextEngineState.sets.length > setHistory.length;
    const nextTimeouts = setAdvanced ? { home: defaultTimeouts, away: defaultTimeouts } : timeouts;
    if (setAdvanced) {
      setTimeouts(nextTimeouts);
      setSetHistory(nextEngineState.sets.map((s) => ({ ...s, home: s.home, away: s.away })));
      setSetsWon({ home: nextEngineState.final_sets[0], away: nextEngineState.final_sets[1] });
    }

    setCurrentPoints(nextEngineState.current);
    setServerIdx(nextEngineState.serving_index);
    setServerNumber(nextEngineState.server_number);
    setTechTimeoutAlert(Boolean(nextEngineState.volleyball.technical_timeout));
    setChangeEndsAlert(Boolean(nextEngineState.volleyball.change_ends));

    const newScores = {
      ...prevSnapshot,
      ...nextEngineState,
      volleyball: {
        ...prevSnapshot.volleyball,
        ...nextEngineState.volleyball,
        timeouts: nextTimeouts,
      },
    };

    if (isPro && detailedStatsEnabled) {
      setLastScoresSnapshot(newScores);
      setPendingStatTag({
        teamName: side === "home" ? teamHome : teamAway,
        scoreLabel: `${nextEngineState.current.home}-${nextEngineState.current.away}`,
        setAdvanced,
      });
    } else {
      setPendingStatTag(null);
    }

    const enqueueWrite = async () => {
      pendingWritesRef.current += 1;
      try {
        const res = await recordMatchEventAtomic(supabase, {
          matchId: matchData.id,
          newScores,
          newStatus: nextEngineState.match_won ? "completed" : undefined,
          eventData: {
            type: "point_won",
            side,
          },
        });
        return res;
      } finally {
        pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
      }
    };

    const writePromise = writeQueueRef.current.then(enqueueWrite, enqueueWrite);
    writeQueueRef.current = writePromise;
    const { error } = await writePromise;

    if (error) {
      console.error("Error recording point:", error);
      // Roll back optimistic state so the console stays in sync with persisted DB state
      setUndoStack((prev) => prev.slice(0, -1));
      setCurrentPoints(prevSnapshot.current);
      if (setAdvanced) {
        setSetHistory(setHistory);
        setSetsWon(setsWon);
        setTimeouts(timeouts);
      }
      setServerIdx(serverIdx);
      setServerNumber(serverNumber);
      setTechTimeoutAlert(techTimeoutAlert);
      setChangeEndsAlert(changeEndsAlert);
      toast.error(error.message || "Erro ao registar ponto");
    }
  };

  const handleTagLastRally = async (tagKey: string) => {
    if (!canEdit || !isPro || !lastScoresSnapshot || !pendingStatTag) return;
    playSound("tap");

    const vball = { ...(lastScoresSnapshot.volleyball || {}) };
    const updatedSets = Array.isArray(lastScoresSnapshot.sets)
      ? [...lastScoresSnapshot.sets]
      : Array.isArray(vball.sets)
      ? [...vball.sets]
      : [];
    const updatedCurrentRallies = Array.isArray(vball.current_set_rallies)
      ? [...vball.current_set_rallies]
      : [];

    if (pendingStatTag.setAdvanced && updatedSets.length > 0) {
      const lastSet = { ...updatedSets[updatedSets.length - 1] };
      const rallies = Array.isArray(lastSet.rallies_history) ? [...lastSet.rallies_history] : [];
      if (rallies.length > 0) {
        rallies[rallies.length - 1] = { ...rallies[rallies.length - 1], stat_tag: tagKey };
        lastSet.rallies_history = rallies;
        updatedSets[updatedSets.length - 1] = lastSet;
      }
    } else if (updatedCurrentRallies.length > 0) {
      updatedCurrentRallies[updatedCurrentRallies.length - 1] = {
        ...updatedCurrentRallies[updatedCurrentRallies.length - 1],
        stat_tag: tagKey,
      };
    }

    const updatedScores = {
      ...lastScoresSnapshot,
      sets: updatedSets,
      set_scores: updatedSets.map((s: any) => ({
        home: s.home ?? s.team1 ?? 0,
        away: s.away ?? s.team2 ?? 0,
      })),
      volleyball: {
        ...vball,
        current_set_rallies: updatedCurrentRallies,
      },
    };

    setLastScoresSnapshot(updatedScores);
    setPendingStatTag(null);

    const { error } = await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updatedScores,
      eventData: {
        type: "stat_tag",
        stat_tag: tagKey,
      },
    });
    if (error) {
      toast.error(error.message || "Erro ao registar estatística");
    }
  };

  const handleToggleServe = async (idx: 0 | 1) => {
    if (!canEdit) return;
    setServerIdx(idx);
    const { error } = await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      eventData: { type: "toggle_serve", serving_index: idx },
      newScores: {
        ...(matchData?.scores || {}),
        serving_index: idx,
      },
    });
    if (error) {
      console.error("Error toggling server:", error);
      toast.error("Erro ao atualizar servidor");
    }
  };

  const handleUndoPoint = async (side: "home" | "away") => {
    if (!canEdit) return;
    if (currentPoints[side] <= 0 && undoStack.length === 0) return;

    if (undoStack.length > 0) {
      const prev = undoStack[undoStack.length - 1];
      setUndoStack((s) => s.slice(0, -1));
      setCurrentPoints(prev.current ?? { home: 0, away: 0 });
      const prevSets = (prev.sets ?? []).map((s: any) => ({
        home: s.team1 ?? s.home ?? 0,
        away: s.team2 ?? s.away ?? 0,
      }));
      setSetHistory(prevSets);
      setSetsWon({
        home: prevSets.filter((s: any) => s.home > s.away).length,
        away: prevSets.filter((s: any) => s.away > s.home).length,
      });
      setServerIdx(prev.serving_index ?? serverIdx);
      setServerNumber(prev.server_number);
      if (prev.volleyball?.timeouts) setTimeouts(prev.volleyball.timeouts);
      setTechTimeoutAlert(false);
      setChangeEndsAlert(false);

      await recordMatchEventAtomic(supabase, {
        matchId: matchData.id,
        newScores: prev,
        eventData: {
          type: "correct_score",
          side,
          current: prev.current,
        },
      });
      toast.info("Ponto corrigido (-1)");
      return;
    }

    const newPoints = {
      ...currentPoints,
      [side]: Math.max(0, currentPoints[side] - 1),
    };
    setCurrentPoints(newPoints);

    const updatedScores = {
      ...matchData.scores,
      current: newPoints,
    };

    await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updatedScores,
      eventData: {
        type: "correct_score",
        side,
        current: newPoints,
      },
    });

    toast.info("Ponto corrigido (-1)");
  };

  const handleTimeout = async (side: "home" | "away") => {
    if (!canEdit || timeouts[side] <= 0) return;
    const newTimeouts = { ...timeouts, [side]: timeouts[side] - 1 };
    setTimeouts(newTimeouts);

    const updatedScores = {
      ...matchData.scores,
      volleyball: {
        ...(matchData.scores?.volleyball || {}),
        timeouts: newTimeouts,
      },
    };

    await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updatedScores,
      eventData: {
        type: "timeout",
        side,
        set: currentSetNum,
        score_after: { home: currentPoints.home, away: currentPoints.away },
        timeouts: newTimeouts,
      },
    });

    toast.info(`Desconto de tempo pedido por ${side === "home" ? teamHome : teamAway}`);
  };

  const handleFinalizeMatch = () => {
    if (!canEdit) return;
    setIsFinalizeModalOpen(true);
  };

  const confirmFinalizeMatch = async () => {
    if (!canEdit) return;
    setIsFinalizeModalOpen(false);
    const { error } = await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newStatus: "completed",
      eventData: {
        type: "match_finished",
      },
    });

    if (!error) {
      toast.success(locale === "pt" ? "Encontro terminado!" : "Match finished!");
    }
  };

  const currentSetNum = setHistory.length + 1;
  const isDecidingSet = currentSetNum === defaultMaxSets;
  const activeLimit = isDecidingSet ? defaultDecidingPoints : defaultPointsPerSet;

  // Alerts logic
  const isDeuce = 
    currentPoints.home >= activeLimit - 1 && 
    currentPoints.away >= activeLimit - 1 &&
    currentPoints.home === currentPoints.away &&
    (!pointCap || currentPoints.home < pointCap - 1);

  const isAdvantage = 
    (currentPoints.home >= activeLimit || currentPoints.away >= activeLimit) && 
    Math.abs(currentPoints.home - currentPoints.away) === 1 &&
    (!pointCap || (currentPoints.home < pointCap && currentPoints.away < pointCap));

  const isHardCapReached = pointCap && 
    currentPoints.home >= pointCap - 1 && 
    currentPoints.away >= pointCap - 1;

  // Court switch reminder
  const maxPoints = Math.max(currentPoints.home, currentPoints.away);
  const isCourtSwitch =
    changeEndsAlert ||
    (isBeachVolleyball
      ? (currentPoints.home + currentPoints.away) > 0 &&
        (currentPoints.home + currentPoints.away) % (isDecidingSet ? 5 : 7) === 0
      : isBadminton
      ? isDecidingSet && maxPoints === 11 && currentPoints.home !== currentPoints.away
      : isTableTennis
      ? isDecidingSet && maxPoints === 5 && currentPoints.home !== currentPoints.away
      : !isPickleball && isDecidingSet && maxPoints === 8 && currentPoints.home !== currentPoints.away);

  const renderTeamColumn = (side: "home" | "away") => {
    const isHome = side === "home";
    const idx = isHome ? 0 : 1;
    const teamName = isHome ? teamHome : teamAway;
    const isServing = serverIdx === idx;
    const points = isHome ? currentPoints.home : currentPoints.away;
    const sets = isHome ? setsWon.home : setsWon.away;
    const teamTimeouts = isHome ? timeouts.home : timeouts.away;

    return (
      <ScoreboardTeamColumn
        teamName={teamName}
        subLabel={
          isServing ? (
            <span className="inline-flex items-center gap-1.5 text-xs compact:text-[11px] font-medium text-text-primary bg-surface-container-high px-2.5 compact:px-2 py-0.5 rounded-md border border-outline-variant">
              <span className="w-1.5 h-1.5 rounded-full bg-text-primary"></span>
              {translations.scoreboard.serving}
              {isPickleball && serverNumber !== undefined && (
                <span className="ml-1 text-[10px] font-bold opacity-80">#{serverNumber}</span>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center text-text-muted text-xs compact:text-[11px] font-medium px-2 py-0.5">
              {locale === "pt" ? "Receção" : "Receiving"}
            </span>
          )
        }
        score={points}
        pills={
          <>
            <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-medium">
              {translations.scoreboard.setsShort} <span className="font-digital text-sm compact:text-xs text-text-primary">{sets}</span>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-medium">
              {translations.scoreboard.timeoutShort} <span className="font-digital text-sm compact:text-xs text-text-primary">{teamTimeouts}/2</span>
            </span>
          </>
        }
      />
    );
  };

  const renderTeamActions = (side: "home" | "away") => {
    const isHome = side === "home";
    const idx = isHome ? 0 : 1;
    const points = isHome ? currentPoints.home : currentPoints.away;
    const teamTimeouts = isHome ? timeouts.home : timeouts.away;

    return (
      <div className="flex flex-col items-center gap-2 landscape-compact:gap-1 w-full mt-3 landscape-compact:mt-0">
        <div className="flex landscape-compact:flex-col items-center gap-2 landscape-compact:gap-1 w-full landscape-compact:w-auto">
          <ScoreboardActionButton
            variant="primary"
            onClick={() => handlePoint(side)}
            className="flex-1"
            title={translations.scoreboard.point}
          >
            <span className="material-symbols-outlined text-[14px] landscape-compact:text-[13px]" aria-hidden="true">add</span>
            <span className="landscape-compact:hidden">{translations.scoreboard.point}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">Pt</span>
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => handleUndoPoint(side)}
            disabled={points <= 0 && undoStack.length === 0}
            title={translations.scoreboard.undo}
          >
            <span className="material-symbols-outlined text-[14px] landscape-compact:text-[13px]" aria-hidden="true">undo</span>
            <span>{translations.scoreboard.undo}</span>
          </ScoreboardActionButton>
        </div>

        <div className="flex landscape-compact:flex-col items-center gap-2 landscape-compact:gap-1 w-full landscape-compact:w-auto">
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => handleTimeout(side)}
            disabled={teamTimeouts <= 0}
            className="flex-1"
            title={translations.scoreboard.timeout}
          >
            <span className="landscape-compact:hidden">{translations.scoreboard.timeout}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">{locale === "pt" ? "Desc" : "TO"}</span>
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => handleToggleServe(idx as 0 | 1)}
            className="flex-1"
            title={translations.scoreboard.volleyball.toggleServe}
          >
            <span className="landscape-compact:hidden">{translations.scoreboard.volleyball.toggleServe}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">{locale === "pt" ? "Srv" : "Srv"}</span>
          </ScoreboardActionButton>
        </div>
      </div>
    );
  };

  const handleToggleStats = () => {
    if (!isPro) {
      toast.info(
        locale === "pt"
          ? "O modo de estatísticas detalhadas (Ataque, Bloco, Ás, Erro) é exclusivo do plano PRO."
          : "Detailed Stat Mode (Spike, Block, Ace, Error) is available on ScoreBoard PRO."
      );
      return;
    }
    setDetailedStatsEnabled((prev) => {
      if (prev) setPendingStatTag(null);
      return !prev;
    });
  };

  const renderStatsButton = (compact = false) => (
    <button
      type="button"
      onClick={handleToggleStats}
      aria-pressed={isPro && detailedStatsEnabled}
      title={
        isPro
          ? detailedStatsEnabled
            ? "Detailed stats enabled"
            : "Enable detailed stats"
          : locale === "pt"
          ? "Estatísticas detalhadas (PRO)"
          : "Detailed stats (PRO)"
      }
      className={`${
        compact ? "h-7 px-2 text-[11px]" : "px-2.5 py-1.5 text-xs"
      } rounded-lg border font-medium flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
        isPro && detailedStatsEnabled
          ? "bg-text-primary text-surface-container-lowest border-text-primary"
          : "bg-surface-container-high hover:bg-surface-container-highest border-outline-variant text-text-secondary hover:text-text-primary"
      }`}
    >
      <span className="material-symbols-outlined text-[14px]">
        {isPro ? "analytics" : "lock"}
      </span>
      <span className={compact ? "hidden sm:inline" : ""}>
        {isPro ? (detailedStatsEnabled ? "Stats: ON" : "Stats") : "Stats"}
      </span>
    </button>
  );

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col items-center flex-1 min-h-0">
      {/* First Server Selector Modal */}
      {serverIdx === null && canEdit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="volleyball-first-server-title"
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[100] animate-in fade-in duration-200"
        >
          <div className="w-full max-w-sm bg-surface-container rounded-2xl shadow-2xl border border-outline-variant p-6 text-center">
            <h3 id="volleyball-first-server-title" className="text-base font-semibold text-text-primary">
              {translations.scoreboard.volleyball.firstServePrompt}
            </h3>
            <p className="text-xs text-text-muted mt-1 mb-5">
              {locale === "pt"
                ? "Escolhe quem serve primeiro para iniciar o jogo"
                : "Choose who serves first to start the match"}
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              {[0, 1].map((idx) => (
                <button
                  key={idx}
                  onClick={() => handleToss(idx)}
                  disabled={isTossing || !canEdit}
                  className="flex-1 bg-text-primary hover:bg-white text-surface-container-lowest py-2.5 px-4 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer truncate"
                >
                  {matchData.participants?.[idx]?.name ||
                    (locale === "pt" ? `Equipa ${idx + 1}` : `Team ${idx + 1}`)}
                </button>
              ))}
            </div>
            {matchData?.id && (
              <Link
                href={`/match/${matchData.id}`}
                className="inline-flex items-center gap-1.5 mt-4 text-xs text-text-muted hover:text-text-primary transition-colors"
              >
                <span className="material-symbols-outlined text-sm">arrow_back</span>
                {locale === "pt" ? "Voltar ao jogo" : "Back to match"}
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Top Banner / Match Info */}
      <ScoreboardHeader
        sportType={matchData.sport_type}
        sportLabel={getSportTranslation(matchData.sport_type, t)}
        eventName={matchData?.tournaments?.name || (locale === "pt" ? "Jogo Isolado" : "Single Match")}
        teamHome={teamHome}
        teamAway={teamAway}
        rightSlot={
          <div className="flex items-center gap-2">
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setSidesSwapped((prev) => !prev)}
                  aria-pressed={sidesSwapped}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                    sidesSwapped
                      ? "bg-surface-container-highest text-text-primary border-outline"
                      : "bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary border-outline-variant"
                  }`}
                  title={locale === "pt" ? "Trocar lados (apenas visual)" : "Swap sides (console only)"}
                >
                  <span className="material-symbols-outlined text-[15px]">sync_alt</span>
                  <span className="hidden sm:inline">{locale === "pt" ? "Trocar" : "Swap"}</span>
                </button>
                {renderStatsButton(false)}
              </>
            )}
            {canEdit && isIndoorVolleyball && (
              <button
                type="button"
                onClick={() => setIsSubModalOpen(true)}
                className="px-2.5 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary border border-outline-variant text-xs font-medium flex items-center gap-1 cursor-pointer"
                title={locale === "pt" ? "Substituição" : "Substitution"}
              >
                <span className="material-symbols-outlined text-[15px]">swap_horiz</span>
                <span>Sub</span>
              </button>
            )}
            <div className="flex items-center gap-1 bg-surface-container-high p-1 rounded-lg border border-outline-variant">
              {Array.from({ length: defaultMaxSets }).map((_, idx) => {
                const setNum = idx + 1;
                const isCurrent = setNum === currentSetNum;
                const isCompleted = setNum < currentSetNum;
                return (
                  <span
                    key={setNum}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      isCurrent
                        ? "bg-surface-container text-text-primary shadow-sm border border-outline-variant"
                        : isCompleted
                        ? "text-text-secondary"
                        : "text-text-muted/50"
                    }`}
                  >
                    Set {setNum}
                    {isCompleted && setHistory[idx] && (
                      <span className="ml-1.5 font-digital text-xs text-text-muted">
                        {setHistory[idx].home}-{setHistory[idx].away}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        }
      />

      {/* Alert Banners */}
      {(isCourtSwitch || techTimeoutAlert || isDeuce || isAdvantage || isHardCapReached) && (
        <div className="w-full mb-6 space-y-2.5">
          {techTimeoutAlert && (
            <div className="bg-sky-500/10 border border-sky-500/30 px-4 py-2.5 rounded-xl flex items-center gap-2.5">
              <span className="material-symbols-outlined text-sky-400 text-base">timer</span>
              <p className="text-sky-200 text-xs font-medium">
                {locale === "pt"
                  ? "Tempo Técnico Obrigatório (21 pts)"
                  : "Technical Timeout (21 pts)"}
              </p>
            </div>
          )}
          {isCourtSwitch && (
            <div className="bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined text-amber-400 text-base shrink-0">sync_alt</span>
                <p className="text-amber-200 text-xs font-medium">
                  {locale === "pt"
                    ? `Troca de Campo Obrigatória (${
                        isBeachVolleyball
                          ? isDecidingSet
                            ? "múltiplos de 5 pontos"
                            : "múltiplos de 7 pontos"
                          : isBadminton
                          ? "11 pontos na negra"
                          : isTableTennis
                          ? "5 pontos na negra"
                          : "8 pontos na negra"
                      })`
                    : "Mandatory Court Switch"}
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setSidesSwapped((prev) => !prev)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 border border-amber-400/40 text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">sync_alt</span>
                  <span>{locale === "pt" ? "Trocar lados" : "Swap sides"}</span>
                </button>
              )}
            </div>
          )}
          {isDeuce && (
            <div className="bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 rounded-xl flex items-center gap-2.5">
              <span className="material-symbols-outlined text-amber-400 text-base">warning</span>
              <p className="text-amber-200 text-xs font-medium">
                Vantagens (Deuce): Diferença de 2 pontos necessária
              </p>
            </div>
          )}
          {isAdvantage && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 rounded-xl flex items-center gap-2.5">
              <span className="material-symbols-outlined text-emerald-400 text-base">sports_score</span>
              <p className="text-emerald-200 text-xs font-medium">
                Ponto de Set (Set Point)
              </p>
            </div>
          )}
          {isHardCapReached && (
            <div className="bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 rounded-xl flex items-center gap-2.5">
              <span className="material-symbols-outlined text-rose-400 text-base">report</span>
              <p className="text-rose-200 text-xs font-medium">
                Limite de Pontos ({pointCap}): Ponto seguinte vence o set
              </p>
            </div>
          )}
        </div>
      )}

      {/* Main Scoreboard Display (3 Columns) */}
      <ScoreboardMainCard
        compactHeader={{
          sportType: matchData.sport_type,
          sportLabel: getSportTranslation(matchData.sport_type, t),
          eventName: matchData?.tournaments?.name || (locale === "pt" ? "Jogo Isolado" : "Single Match"),
          statusBadge: `Set ${currentSetNum}`,
          extraActions: canEdit ? renderStatsButton(true) : undefined,
          onFinish: canEdit ? handleFinalizeMatch : undefined,
        }}
        left={renderTeamColumn(sidesSwapped ? "away" : "home")}
        leftActions={canEdit ? renderTeamActions(sidesSwapped ? "away" : "home") : undefined}
        center={
          <div className="flex flex-col items-center text-center order-1 md:order-2 py-4 compact:py-0">
            <span className="text-xs font-medium text-text-muted mb-1.5">
              {isDecidingSet
                ? translations.scoreboard.volleyball.setDecider.replace("{set}", String(currentSetNum))
                : `Set ${currentSetNum}`}
            </span>

            {/* Target Points */}
            <div className="flex items-center gap-3 my-2 compact:my-0.5">
              <div className="text-3xl md:text-4xl compact:text-2xl font-digital text-text-primary py-2 compact:py-1 px-6 compact:px-4 rounded-xl bg-surface-container-high border border-outline-variant tracking-wide">
                {activeLimit}
              </div>
            </div>
            <span className="text-[11px] text-text-muted mt-1 font-medium">
              {translations.scoreboard.volleyball.setLimit}
            </span>

            {/* Set Match Status Info */}
            <div className="flex items-center gap-2 mt-3 compact:mt-1.5 text-xs compact:text-[11px] text-text-muted">
              <span>{locale === "pt" ? `Melhor de ${defaultMaxSets} Sets` : `Best of ${defaultMaxSets} Sets`}</span>
              <span>•</span>
              <span>{translations.scoreboard.volleyball.deuceAdv2}</span>
            </div>

            {canEdit && isIndoorVolleyball && (
              <button
                type="button"
                onClick={() => setIsSubModalOpen(true)}
                className="hidden compact:inline-flex mt-2 px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary border border-outline-variant text-xs font-medium items-center gap-1 cursor-pointer"
                title={locale === "pt" ? "Substituição" : "Substitution"}
              >
                <span className="material-symbols-outlined text-[14px]">swap_horiz</span>
                <span>Sub</span>
              </button>
            )}
          </div>
        }
        right={renderTeamColumn(sidesSwapped ? "home" : "away")}
        rightActions={canEdit ? renderTeamActions(sidesSwapped ? "home" : "away") : undefined}
      />

      {canEdit && isPro && detailedStatsEnabled && pendingStatTag && (
        <div className="w-full flex flex-wrap items-center gap-1.5 mb-4 px-1">
          <span className="text-[11px] font-mono text-text-muted">
            {pendingStatTag.scoreLabel}:
          </span>
          {statTagOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => handleTagLastRally(opt.key)}
              className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-[11px] font-medium text-text-primary transition-colors cursor-pointer"
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPendingStatTag(null)}
            className="p-1 text-text-muted hover:text-text-primary cursor-pointer"
            aria-label="Dismiss stat tag"
          >
            <span className="material-symbols-outlined text-[14px]">close</span>
          </button>
        </div>
      )}

      {/* Set by Set Breakdown Table */}
      <ScoreboardSummaryCard title={locale === "pt" ? "Resumo por Set" : "Set Summary"}>
        <div className="overflow-x-auto">
          <table className="w-full text-center text-sm">
            <thead>
              <tr className="border-b border-outline-variant text-text-muted text-xs font-medium">
                <th className="py-2.5 px-4 text-left">{locale === "pt" ? "Equipa" : "Team"}</th>
                {Array.from({ length: defaultMaxSets }).map((_, idx) => (
                  <th key={idx} className="py-2.5 px-3">Set {idx + 1}</th>
                ))}
                <th className="py-2.5 px-4 font-semibold text-text-primary">Sets</th>
                <th className="py-2.5 px-4 font-semibold text-text-primary">Total Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant font-digital text-base">
              <tr>
                <td className="py-3 px-4 text-left font-sans text-text-primary font-medium">
                  {teamHome}
                </td>
                {Array.from({ length: defaultMaxSets }).map((_, idx) => {
                  const setNum = idx + 1;
                  const pts = setNum === currentSetNum ? currentPoints.home : (setHistory[idx]?.home ?? "-");
                  return (
                    <td key={idx} className={`py-3 px-3 ${setNum === currentSetNum ? "text-text-primary font-semibold" : "text-text-secondary"}`}>
                      {pts}
                    </td>
                  );
                })}
                <td className="py-3 px-4 font-semibold text-text-primary">{setsWon.home}</td>
                <td className="py-3 px-4 font-semibold text-text-secondary">
                  {setHistory.reduce((sum, s) => sum + s.home, 0) + currentPoints.home}
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 text-left font-sans text-text-primary font-medium">
                  {teamAway}
                </td>
                {Array.from({ length: defaultMaxSets }).map((_, idx) => {
                  const setNum = idx + 1;
                  const pts = setNum === currentSetNum ? currentPoints.away : (setHistory[idx]?.away ?? "-");
                  return (
                    <td key={idx} className={`py-3 px-3 ${setNum === currentSetNum ? "text-text-primary font-semibold" : "text-text-secondary"}`}>
                      {pts}
                    </td>
                  );
                })}
                <td className="py-3 px-4 font-semibold text-text-primary">{setsWon.away}</td>
                <td className="py-3 px-4 font-semibold text-text-secondary">
                  {setHistory.reduce((sum, s) => sum + s.away, 0) + currentPoints.away}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </ScoreboardSummaryCard>

      {/* Bottom Controls / Finalize */}
      {canEdit && (
        <ScoreboardFinalizeButton onClick={handleFinalizeMatch} label={translations.scoreboard.endMatch} />
      )}

      <ConfirmationModal
        isOpen={isFinalizeModalOpen}
        onClose={() => setIsFinalizeModalOpen(false)}
        onConfirm={confirmFinalizeMatch}
        title={translations.scoreboard.endMatch}
        message={
          locale === "pt"
            ? "Tens a certeza que queres terminar este encontro de Voleibol?"
            : "Are you sure you want to end this Volleyball match?"
        }
        confirmText={translations.scoreboard.endMatch}
        cancelText={t("common.cancel")}
        isDanger
      />

      {isIndoorVolleyball && (
        <SubstitutionModal
          isOpen={isSubModalOpen}
          onClose={() => setIsSubModalOpen(false)}
          teamNames={[teamHome, teamAway]}
          rosters={rosters}
          maxSubstitutions={
            rules && "max_substitutions" in rules
              ? rules.max_substitutions
              : matchData?.settings && "max_substitutions" in matchData.settings
              ? matchData.settings.max_substitutions
              : 6
          }
          substitutionsUsed={{
            home: setSubsHistory[currentSetNum]?.home?.length || 0,
            away: setSubsHistory[currentSetNum]?.away?.length || 0,
          }}
          volleyballSetSubs={
            setSubsHistory[currentSetNum] || { home: [], away: [] }
          }
          onSubmit={(side, playerOut, playerIn) => {
            const currentSetEntry = setSubsHistory[currentSetNum] || { home: [], away: [] };
            const nextSetEntry = {
              ...currentSetEntry,
              [side]: [...currentSetEntry[side], { player_out: playerOut, player_in: playerIn }],
            };
            const nextHistory = { ...setSubsHistory, [currentSetNum]: nextSetEntry };
            setSetSubsHistory(nextHistory);
            void recordMatchEventAtomic(supabase, {
              matchId: matchData.id,
              newScores: {
                ...matchData.scores,
                volleyball: {
                  ...(matchData.scores?.volleyball || {}),
                  set_subs: nextHistory,
                },
              },
              eventData: {
                type: "substitution",
                side,
                set: currentSetNum,
                player_out: playerOut,
                player_in: playerIn,
              },
            });
          }}
        />
      )}
    </div>
  );
}
