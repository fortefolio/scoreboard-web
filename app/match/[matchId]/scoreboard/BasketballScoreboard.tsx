"use client";

import { useEffect, useState, useRef } from "react";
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
import {
  ScoreAttributionBar,
  SubstitutionModal,
  type PendingAttribution,
} from "@/components/scoreboard/ScoreAttributionBar";
import type { RosterPlayer } from "@/lib/rosters/roster";

interface QuarterScore {
  home: number;
  away: number;
}

export default function BasketballScoreboard({
  matchData,
  canEdit,
  rules,
}: {
  matchData: any;
  canEdit: boolean;
  rules?: any;
}) {
  const { t, translations, locale } = useTranslation();
  const defaultQuarterMinutes = rules?.quarter_minutes || 10;
  const defaultShotClock = rules?.shot_clock_seconds || 24;

  // Score & Game States
  const [scores, setScores] = useState({ home: 0, away: 0 });
  const [currentPeriod, setCurrentPeriod] = useState("Q1");
  const [quarters, setQuarters] = useState<QuarterScore[]>([
    { home: 0, away: 0 },
    { home: 0, away: 0 },
    { home: 0, away: 0 },
    { home: 0, away: 0 },
  ]);
  const [teamFouls, setTeamFouls] = useState({ home: 0, away: 0 });
  const [timeouts, setTimeouts] = useState({ home: 5, away: 5 });

  const initialQuarterSeconds =
    typeof matchData?.scores?.basketball?.quarter_seconds === "number"
      ? matchData.scores.basketball.quarter_seconds
      : defaultQuarterMinutes * 60;
  const initialStartedAt =
    typeof matchData?.scores?.basketball?.clock_started_at === "number"
      ? matchData.scores.basketball.clock_started_at
      : null;
  const initialRunning = Boolean(matchData?.scores?.basketball?.is_clock_running);

  // Clock
  const [quarterSeconds, setQuarterSeconds] = useState(() => {
    if (initialRunning && initialStartedAt !== null) {
      return Math.max(0, initialQuarterSeconds - Math.max(0, Math.floor((Date.now() - initialStartedAt) / 1000)));
    }
    return initialQuarterSeconds;
  });
  const [isFinalizeModalOpen, setIsFinalizeModalOpen] = useState(false);
  const [isClockRunning, setIsClockRunning] = useState(initialRunning);
  const [clockStartedAt, setClockStartedAt] = useState<number | null>(initialStartedAt);
  const [shotClock, setShotClock] = useState(defaultShotClock);
  const [isShotClockRunning, setIsShotClockRunning] = useState(initialRunning);
  const [rosters, setRosters] = useState<[RosterPlayer[], RosterPlayer[]]>([
    (matchData?.participants?.[0]?.players as RosterPlayer[]) || [],
    (matchData?.participants?.[1]?.players as RosterPlayer[]) || [],
  ]);
  const [pendingAttribution, setPendingAttribution] = useState<PendingAttribution | null>(null);
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [substitutionsUsed, setSubstitutionsUsed] = useState<{ home: number; away: number }>(
    matchData?.scores?.basketball?.substitutions_used || { home: 0, away: 0 }
  );

  const clockTimerRef = useRef<NodeJS.Timeout | null>(null);
  const clockBaseSecondsRef = useRef<number>(initialQuarterSeconds);

  const teamHome = matchData?.participants?.[0]?.name || "Home";
  const teamAway = matchData?.participants?.[1]?.name || "Away";

  // Sync state when matchData updates via real-time
  useEffect(() => {
    if (matchData?.scores) {
      setScores({
        home: matchData.scores.current?.home ?? 0,
        away: matchData.scores.current?.away ?? 0,
      });

      const bball = matchData.scores.basketball || {};
      if (bball.period) setCurrentPeriod(bball.period);
      if (Array.isArray(bball.quarters) && bball.quarters.length > 0) {
        setQuarters(bball.quarters);
      }
      if (bball.fouls) setTeamFouls(bball.fouls);
      if (bball.timeouts) setTimeouts(bball.timeouts);
      const running = typeof bball.is_clock_running === "boolean" ? bball.is_clock_running : false;
      const startedAt = typeof bball.clock_started_at === "number" ? bball.clock_started_at : null;
      if (typeof bball.is_clock_running === "boolean") setIsClockRunning(running);
      setClockStartedAt(startedAt);
      if (typeof bball.quarter_seconds === "number") {
        clockBaseSecondsRef.current = bball.quarter_seconds;
        const remaining =
          running && startedAt !== null
            ? Math.max(0, bball.quarter_seconds - Math.max(0, Math.floor((Date.now() - startedAt) / 1000)))
            : bball.quarter_seconds;
        setQuarterSeconds(remaining);
      }
    }
  }, [matchData?.scores]);

  // Game Clock countdown (wall-clock based so refresh/background throttling never resets or drifts)
  useEffect(() => {
    if (!isClockRunning) {
      if (clockTimerRef.current) clearInterval(clockTimerRef.current);
      return;
    }

    const syncFromWallClock = () => {
      if (typeof clockStartedAt === "number") {
        const elapsed = Math.max(0, Math.floor((Date.now() - clockStartedAt) / 1000));
        const next = Math.max(0, clockBaseSecondsRef.current - elapsed);
        setQuarterSeconds(next);
        if (next <= 0) {
          setIsClockRunning(false);
          setClockStartedAt(null);
        }
      } else {
        setQuarterSeconds((prev: number) => {
          if (prev <= 1) {
            setIsClockRunning(false);
            return 0;
          }
          return prev - 1;
        });
      }

      if (isShotClockRunning) {
        setShotClock((prev: number) => (prev <= 1 ? 0 : prev - 1));
      }
    };

    if (typeof clockStartedAt === "number") {
      syncFromWallClock();
    }
    clockTimerRef.current = setInterval(syncFromWallClock, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") syncFromWallClock();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", syncFromWallClock);

    return () => {
      if (clockTimerRef.current) clearInterval(clockTimerRef.current);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", syncFromWallClock);
    };
  }, [isClockRunning, isShotClockRunning, clockStartedAt]);

  const formatClock = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const getQuarterIndex = (period: string) => {
    switch (period) {
      case "Q1": return 0;
      case "Q2": return 1;
      case "Q3": return 2;
      case "Q4": return 3;
      case "OT": return 4;
      default: return 0;
    }
  };

  // Record points
  const handleScore = async (side: "home" | "away", points: number) => {
    if (!canEdit) return;
    playSound(points < 0 ? "undo" : "tap");

    const newHome = side === "home" ? Math.max(0, scores.home + points) : scores.home;
    const newAway = side === "away" ? Math.max(0, scores.away + points) : scores.away;
    setScores({ home: newHome, away: newAway });

    const qIdx = getQuarterIndex(currentPeriod);
    const updatedQuarters = [...quarters];
    while (updatedQuarters.length <= qIdx) {
      updatedQuarters.push({ home: 0, away: 0 });
    }
    if (points < 0) {
      let targetIdx = qIdx;
      while (targetIdx > 0 && updatedQuarters[targetIdx][side] <= 0) {
        targetIdx--;
      }
      updatedQuarters[targetIdx] = {
        ...updatedQuarters[targetIdx],
        [side]: Math.max(0, updatedQuarters[targetIdx][side] + points),
      };
    } else {
      updatedQuarters[qIdx] = {
        ...updatedQuarters[qIdx],
        [side]: Math.max(0, updatedQuarters[qIdx][side] + points),
      };
    }
    setQuarters(updatedQuarters);

    // Reset shot clock on made basket
    setShotClock(defaultShotClock);

    const updatedScores = {
      ...matchData.scores,
      current: { home: newHome, away: newAway },
      basketball: {
        ...(matchData.scores?.basketball || {}),
        period: currentPeriod,
        quarters: updatedQuarters,
        fouls: teamFouls,
        timeouts,
        quarter_seconds: isClockRunning ? clockBaseSecondsRef.current : quarterSeconds,
        is_clock_running: isClockRunning,
        clock_started_at: isClockRunning ? clockStartedAt : null,
      },
    };

    const idempotencyKey =
      points > 0 && typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : undefined;

    // Save event & score atomically
    const { error } = await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updatedScores,
      idempotencyKey,
      eventData: {
        type: "point_scored",
        side,
        points,
        period: currentPeriod,
      },
    });

    if (error) {
      console.error("Error updating score:", error);
      toast.error("Erro ao gravar pontuação");
      return;
    }

    if (points > 0 && idempotencyKey) {
      setPendingAttribution({
        idempotencyKey,
        side,
        label: `+${points} (${side === "home" ? teamHome : teamAway})`,
      });
    }
  };

  // Toggle clock
  const toggleClock = () => {
    if (!canEdit) return;
    const nextRunning = !isClockRunning;
    const nextStartedAt = nextRunning ? Date.now() : null;
    clockBaseSecondsRef.current = quarterSeconds;
    setIsClockRunning(nextRunning);
    setIsShotClockRunning(nextRunning);
    setClockStartedAt(nextStartedAt);

    const updatedScores = {
      ...matchData.scores,
      current: { home: scores.home, away: scores.away },
      basketball: {
        ...(matchData.scores?.basketball || {}),
        period: currentPeriod,
        quarters,
        fouls: teamFouls,
        timeouts,
        quarter_seconds: quarterSeconds,
        is_clock_running: nextRunning,
        clock_started_at: nextStartedAt,
      },
    };
    void recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updatedScores,
      ...(nextRunning && matchData?.status === "scheduled" ? { newStatus: "ongoing" } : {}),
      eventData: {
        type: nextRunning ? "clock_resumed" : "clock_paused",
        period: currentPeriod,
        quarter_seconds: quarterSeconds,
        timer_started_at: nextStartedAt,
      },
    });
  };

  // Reset shot clock
  const resetShotClock = (seconds: number) => {
    if (!canEdit) return;
    setShotClock(seconds);
  };

  // Change period
  const changePeriod = async (period: string) => {
    if (!canEdit) return;
    const nextQuarterSeconds = period === "OT" ? 5 * 60 : defaultQuarterMinutes * 60;
    clockBaseSecondsRef.current = nextQuarterSeconds;
    setCurrentPeriod(period);
    setQuarterSeconds(nextQuarterSeconds);
    setShotClock(defaultShotClock);
    setIsClockRunning(false);
    setIsShotClockRunning(false);
    setClockStartedAt(null);
    setTeamFouls({ home: 0, away: 0 }); // Team fouls reset each quarter

    const updatedScores = {
      ...matchData.scores,
      basketball: {
        ...(matchData.scores?.basketball || {}),
        period,
        quarters,
        fouls: { home: 0, away: 0 },
        timeouts,
        quarter_seconds: nextQuarterSeconds,
        is_clock_running: false,
        clock_started_at: null,
      },
    };

    await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updatedScores,
      eventData: {
        type: "period_changed",
        period,
      },
    });

    toast.info(`Início de ${period}`);
  };

  // Add foul
  const addFoul = async (side: "home" | "away") => {
    if (!canEdit) return;
    const newFouls = { ...teamFouls, [side]: teamFouls[side] + 1 };
    setTeamFouls(newFouls);

    const updatedScores = {
      ...matchData.scores,
      basketball: {
        ...(matchData.scores?.basketball || {}),
        period: currentPeriod,
        quarters,
        fouls: newFouls,
        timeouts,
        quarter_seconds: isClockRunning ? clockBaseSecondsRef.current : quarterSeconds,
        is_clock_running: isClockRunning,
        clock_started_at: isClockRunning ? clockStartedAt : null,
      },
    };

    await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updatedScores,
      eventData: {
        type: "foul",
        side,
        fouls: newFouls,
      },
    });

    if (newFouls[side] >= 5) {
      toast.warning(`BÓNUS: Equipa de ${side === "home" ? teamHome : teamAway} atingiu 5 faltas!`);
    }
  };

  // Use timeout
  const consumeTimeout = async (side: "home" | "away") => {
    if (!canEdit || timeouts[side] <= 0) return;
    const newTimeouts = { ...timeouts, [side]: timeouts[side] - 1 };
    clockBaseSecondsRef.current = quarterSeconds;
    setTimeouts(newTimeouts);
    setIsClockRunning(false);
    setClockStartedAt(null);

    const updatedScores = {
      ...matchData.scores,
      basketball: {
        ...(matchData.scores?.basketball || {}),
        period: currentPeriod,
        quarters,
        fouls: teamFouls,
        timeouts: newTimeouts,
        quarter_seconds: quarterSeconds,
        is_clock_running: false,
        clock_started_at: null,
      },
    };

    await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updatedScores,
      eventData: {
        type: "timeout",
        side,
        timeouts: newTimeouts,
      },
    });

    toast.info(`Desconto de tempo pedido por ${side === "home" ? teamHome : teamAway}`);
  };

  // Finalize match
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
      toast.success(locale === "pt" ? "Jogo terminado!" : "Match finished!");
    }
  };

  const renderTeamColumn = (side: "home" | "away") => {
    const isHome = side === "home";
    const teamName = isHome ? teamHome : teamAway;
    const fouls = isHome ? teamFouls.home : teamFouls.away;
    const teamTimeouts = isHome ? timeouts.home : timeouts.away;
    const score = isHome ? scores.home : scores.away;

    return (
      <ScoreboardTeamColumn
        teamName={teamName}
        subLabel={
          fouls >= 5 ? (
            <span className="inline-flex items-center gap-1.5 text-xs compact:text-[11px] font-medium text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-md border border-rose-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
              {translations.scoreboard.basketball.bonus}
            </span>
          ) : (
            <span className="inline-flex items-center text-text-muted text-xs compact:text-[11px] font-medium px-2 py-0.5">
              {isHome ? (locale === "pt" ? "Casa" : "Home") : (locale === "pt" ? "Visitante" : "Away")}
            </span>
          )
        }
        score={score}
        pills={
          <>
            <span
              className={`px-2 py-0.5 rounded-md border font-medium ${
                fouls >= 5
                  ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                  : "bg-surface-container-high text-text-secondary border-outline-variant"
              }`}
            >
              {translations.scoreboard.foulsShort} <span className="font-digital text-sm compact:text-xs text-text-primary">{fouls ?? 0}</span>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-medium">
              {translations.scoreboard.timeoutShort} <span className="font-digital text-sm compact:text-xs text-text-primary">{teamTimeouts ?? 0}</span>
            </span>
          </>
        }
      />
    );
  };

  const renderTeamActions = (side: "home" | "away") => {
    const isHome = side === "home";
    const teamTimeouts = isHome ? timeouts.home : timeouts.away;

    return (
      <div className="flex flex-col items-center gap-2 landscape-compact:gap-1 w-full mt-3 landscape-compact:mt-0">
        <div className="grid grid-cols-4 landscape-compact:grid-cols-1 gap-1.5 landscape-compact:gap-1 w-full landscape-compact:w-auto">
          <ScoreboardActionButton
            variant="primary"
            onClick={() => handleScore(side, 1)}
            title="+1"
          >
            +1
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="primary"
            onClick={() => handleScore(side, 2)}
            title="+2"
          >
            +2
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="primary"
            onClick={() => handleScore(side, 3)}
            title="+3"
          >
            +3
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => handleScore(side, -1)}
            title={translations.scoreboard.undo}
          >
            <span className="material-symbols-outlined text-[14px] landscape-compact:text-[13px]" aria-hidden="true">undo</span>
            <span>{translations.scoreboard.undo}</span>
          </ScoreboardActionButton>
        </div>

        <div className="flex landscape-compact:flex-col items-center gap-2 landscape-compact:gap-1 w-full landscape-compact:w-auto">
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => addFoul(side)}
            className="flex-1"
            title={translations.scoreboard.basketball.plusFoul}
          >
            <span className="landscape-compact:hidden">{translations.scoreboard.basketball.plusFoul}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">+F</span>
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => consumeTimeout(side)}
            disabled={teamTimeouts <= 0}
            className="flex-1"
            title={translations.scoreboard.timeout}
          >
            <span className="landscape-compact:hidden">{translations.scoreboard.timeout}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">{locale === "pt" ? "Desc" : "TO"}</span>
          </ScoreboardActionButton>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col items-center flex-1 min-h-0">
      {/* Top Banner / Match Info */}
      <ScoreboardHeader
        sportType="Basketball"
        sportLabel={getSportTranslation("Basketball", t)}
        eventName={matchData?.tournaments?.name || (locale === "pt" ? "Jogo Isolado" : "Single Match")}
        teamHome={teamHome}
        teamAway={teamAway}
        rightSlot={
          <div className="flex items-center gap-2">
            {canEdit && (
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
              {["Q1", "Q2", "Q3", "Q4", "OT"].map((p) => (
                <button
                  key={p}
                  onClick={() => changePeriod(p)}
                  disabled={!canEdit}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    currentPeriod === p
                      ? "bg-surface-container text-text-primary shadow-sm border border-outline-variant"
                      : "text-text-muted hover:text-text-primary"
                  } ${!canEdit ? "cursor-default" : "cursor-pointer"}`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {/* Main Scoreboard Display */}
      <ScoreboardMainCard
        compactHeader={{
          sportType: "Basketball",
          sportLabel: getSportTranslation("Basketball", t),
          eventName: matchData?.tournaments?.name || (locale === "pt" ? "Jogo Isolado" : "Single Match"),
          statusBadge: currentPeriod,
          onFinish: canEdit ? handleFinalizeMatch : undefined,
        }}
        left={renderTeamColumn("home")}
        leftActions={canEdit ? renderTeamActions("home") : undefined}
        center={
          <div className="flex flex-col items-center text-center order-1 md:order-2 py-4 compact:py-0">
            <span className="text-xs font-medium text-text-muted mb-1.5">
              {currentPeriod}
            </span>

            {/* Game Clock */}
            <div className="flex items-center gap-3 my-2">
              <div
                onClick={toggleClock}
                className="text-3xl md:text-4xl font-digital text-text-primary py-2 px-6 rounded-xl bg-surface-container-high border border-outline-variant tracking-wide cursor-pointer select-none"
                title="Clique para Iniciar/Pausar o Relógio"
              >
                {formatClock(quarterSeconds)}
              </div>
            </div>

            {/* Shot Clock (24s / 14s) */}
            <div className="flex items-center gap-2 mt-1.5">
              <div className="px-3 py-1 rounded-md bg-surface-container-high border border-outline-variant flex items-center gap-1.5 text-xs text-text-muted font-medium">
                <span>{translations.scoreboard.basketball.possession}:</span>
                <span
                  className={`font-digital text-base ${
                    shotClock <= 5 ? "text-rose-400" : "text-text-primary"
                  }`}
                >
                  {shotClock}
                  <span className="font-sans text-[11px] ml-0.5">s</span>
                </span>
              </div>

              {canEdit && (
                <div className="flex gap-1">
                  <button
                    onClick={() => resetShotClock(24)}
                    className="h-7 px-2.5 text-xs font-medium bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary rounded-md border border-outline-variant transition-colors cursor-pointer"
                    title="Reset 24s"
                  >
                    <span className="font-digital">24</span>s
                  </button>
                  <button
                    onClick={() => resetShotClock(14)}
                    className="h-7 px-2.5 text-xs font-medium bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary rounded-md border border-outline-variant transition-colors cursor-pointer"
                    title="Reset 14s"
                  >
                    <span className="font-digital">14</span>s
                  </button>
                </div>
              )}
            </div>

            {/* Timer controls */}
            {canEdit && (
              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={toggleClock}
                  className={`h-8 px-3.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                    isClockRunning
                      ? "bg-surface-container-high text-text-primary border border-outline-variant"
                      : "bg-text-primary text-surface-container-lowest hover:opacity-90"
                  }`}
                >
                  <span className="material-symbols-outlined text-sm">
                    {isClockRunning ? "pause" : "play_arrow"}
                  </span>
                  {isClockRunning ? (locale === "pt" ? "Pausar" : "Pause") : (locale === "pt" ? "Iniciar" : "Start")}
                </button>
                <button
                  onClick={() => setQuarterSeconds(defaultQuarterMinutes * 60)}
                  className="h-8 px-2.5 bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary rounded-lg border border-outline-variant transition-colors cursor-pointer flex items-center justify-center"
                  title="Repor Tempo"
                >
                  <span className="material-symbols-outlined text-[15px]">restart_alt</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSubModalOpen(true)}
                  className="hidden compact:inline-flex h-8 px-2.5 bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary rounded-lg border border-outline-variant transition-colors cursor-pointer items-center gap-1 text-xs font-medium"
                  title={locale === "pt" ? "Substituição" : "Substitution"}
                >
                  <span className="material-symbols-outlined text-[14px]">swap_horiz</span>
                  <span>Sub</span>
                </button>
              </div>
            )}
          </div>
        }
        right={renderTeamColumn("away")}
        rightActions={canEdit ? renderTeamActions("away") : undefined}
      />

      {canEdit && (
        <ScoreAttributionBar
          matchId={matchData.id}
          sportType={matchData?.sport_type || "Basketball"}
          pending={pendingAttribution}
          players={
            pendingAttribution
              ? rosters[pendingAttribution.side === "home" ? 0 : 1]
              : []
          }
          onDismiss={() => setPendingAttribution(null)}
          onPlayerAdded={(side, player) => {
            const idx = side === "home" ? 0 : 1;
            setRosters((prev) => {
              const next: [RosterPlayer[], RosterPlayer[]] = [prev[0], prev[1]];
              if (!next[idx].some((p) => p.name.toLowerCase() === player.name.toLowerCase())) {
                next[idx] = [...next[idx], player];
              }
              return next;
            });
          }}
        />
      )}

      {/* Quarter by Quarter Breakdown Table */}
      <ScoreboardSummaryCard title={locale === "pt" ? "Resumo por Período" : "Quarter Breakdown"}>
        <div className="overflow-x-auto">
          <table className="w-full text-center text-sm">
            <thead>
              <tr className="border-b border-outline-variant text-text-muted text-xs font-medium">
                <th className="py-2.5 px-4 text-left">{locale === "pt" ? "Equipa" : "Team"}</th>
                <th className="py-2.5 px-3">Q1</th>
                <th className="py-2.5 px-3">Q2</th>
                <th className="py-2.5 px-3">Q3</th>
                <th className="py-2.5 px-3">Q4</th>
                {quarters.length > 4 && <th className="py-2.5 px-3">OT</th>}
                <th className="py-2.5 px-4 font-semibold text-text-primary">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant font-digital text-base">
              <tr>
                <td className="py-3 px-4 text-left font-sans text-text-primary font-medium">
                  {teamHome}
                </td>
                <td className="py-3 px-3 text-text-secondary">{quarters[0]?.home ?? 0}</td>
                <td className="py-3 px-3 text-text-secondary">{quarters[1]?.home ?? 0}</td>
                <td className="py-3 px-3 text-text-secondary">{quarters[2]?.home ?? 0}</td>
                <td className="py-3 px-3 text-text-secondary">{quarters[3]?.home ?? 0}</td>
                {quarters.length > 4 && <td className="py-3 px-3 text-text-secondary">{quarters[4]?.home ?? 0}</td>}
                <td className="py-3 px-4 font-semibold text-text-primary">{scores.home}</td>
              </tr>
              <tr>
                <td className="py-3 px-4 text-left font-sans text-text-primary font-medium">
                  {teamAway}
                </td>
                <td className="py-3 px-3 text-text-secondary">{quarters[0]?.away ?? 0}</td>
                <td className="py-3 px-3 text-text-secondary">{quarters[1]?.away ?? 0}</td>
                <td className="py-3 px-3 text-text-secondary">{quarters[2]?.away ?? 0}</td>
                <td className="py-3 px-3 text-text-secondary">{quarters[3]?.away ?? 0}</td>
                {quarters.length > 4 && <td className="py-3 px-3 text-text-secondary">{quarters[4]?.away ?? 0}</td>}
                <td className="py-3 px-4 font-semibold text-text-primary">{scores.away}</td>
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
            ? "Tens a certeza que queres terminar este jogo de Basquetebol?"
            : "Are you sure you want to end this Basketball match?"
        }
        confirmText={translations.scoreboard.endMatch}
        cancelText={t("common.cancel")}
        isDanger
      />

      <SubstitutionModal
        isOpen={isSubModalOpen}
        onClose={() => setIsSubModalOpen(false)}
        teamNames={[teamHome, teamAway]}
        rosters={rosters}
        maxSubstitutions={rules?.max_substitutions ?? matchData?.settings?.max_substitutions ?? null}
        substitutionsUsed={substitutionsUsed}
        onSubmit={(side, playerOut, playerIn) => {
          const nextSubs = { ...substitutionsUsed, [side]: substitutionsUsed[side] + 1 };
          setSubstitutionsUsed(nextSubs);
          void recordMatchEventAtomic(supabase, {
            matchId: matchData.id,
            newScores: {
              ...matchData.scores,
              current: { home: scores.home, away: scores.away },
              basketball: {
                period: currentPeriod,
                quarters,
                fouls: teamFouls,
                timeouts,
                quarter_seconds: quarterSeconds,
                is_clock_running: isClockRunning,
                substitutions_used: nextSubs,
              },
            },
            eventData: {
              type: "substitution",
              side,
              period: currentPeriod,
              player_out: playerOut,
              player_in: playerIn,
            },
          });
        }}
      />
    </div>
  );
}
