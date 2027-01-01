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
import {
  computeFootballElapsedSeconds,
  formatFootballClock,
  getFootballHalfCapSeconds,
  type FootballTieBreaker,
} from "@/lib/scoring/footballClock";
import { getMatchEventName } from "@/lib/utils/matchEventName";
import { useTranslation, getSportTranslation } from "@/lib/i18n";
import {
  ScoreAttributionBar,
  SubstitutionModal,
  type PendingAttribution,
} from "@/components/scoreboard/ScoreAttributionBar";
import { getEligibleScorerPlayers, type RosterPlayer } from "@/lib/rosters/roster";

function normalizeFootballPeriod(raw: unknown): string {
  const s = raw != null ? String(raw).trim() : "";
  if (s === "1" || s === "1st Half") return "1ª Parte";
  if (s === "2" || s === "2nd Half") return "2ª Parte";
  if (s === "Fim") return "Fim do Jogo";
  return s || "1ª Parte";
}

function formatFootballPeriodLabel(period: string, locale: string): string {
  if (locale === "pt") return period;
  if (locale === "es") {
    const esMap: Record<string, string> = {
      "1ª Parte": "1.ª Parte",
      Intervalo: "Descanso",
      "2ª Parte": "2.ª Parte",
      Prolongamento: "Prórroga",
      Penáltis: "Penaltis",
      "Fim do Jogo": "Final",
    };
    return esMap[period] ?? period;
  }
  const enMap: Record<string, string> = {
    "1ª Parte": "1st Half",
    Intervalo: "Half Time",
    "2ª Parte": "2nd Half",
    Prolongamento: "Extra Time",
    Penáltis: "Penalties",
    "Fim do Jogo": "Full Time",
  };
  return enMap[period] ?? period;
}

export default function FootballScoreboard({ 
  matchData, 
  canEdit,
  supabaseClient,
  halfMinutes = 45,
  extraTimeMinutes = 15,
  tieBreaker = "none",
  isPro = false,
}: { 
  matchData: any; 
  canEdit: boolean;
  supabaseClient?: any;
  halfMinutes?: number;
  extraTimeMinutes?: number;
  tieBreaker?: FootballTieBreaker;
  isPro?: boolean;
}) {
  const activeSupabase = supabaseClient || supabase;
  const { t, translations, locale } = useTranslation();
  const isFutsal = matchData?.sport_type === "Futsal";
  const isUltimate = matchData?.sport_type === "Ultimate Frisbee";
  const ultimateTarget = Number(matchData?.settings?.points_per_set) || 15;
  const ultimateHalftime = Math.ceil(ultimateTarget / 2);
  const ultimateMaxTimeouts = 2;
  const sportType = matchData?.sport_type || "Football";
  // Scoring & Match State
  const [goals, setGoals] = useState({ home: 0, away: 0 });
  const [period, setPeriod] = useState("1ª Parte");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isClockRunning, setIsClockRunning] = useState(false);
  const [clockStartedAt, setClockStartedAt] = useState<number | null>(null);
  const [stoppageMinutes, setStoppageMinutes] = useState(0);
  const [wentToExtraTime, setWentToExtraTime] = useState<boolean>(
    Boolean(matchData?.scores?.football?.went_to_extra_time)
  );
  const [penalties, setPenalties] = useState<{ home: number; away: number }>(
    matchData?.scores?.football?.penalties || { home: 0, away: 0 }
  );
  const [isFinalizeModalOpen, setIsFinalizeModalOpen] = useState(false);

  // Stats
  const [yellowCards, setYellowCards] = useState({ home: 0, away: 0 });
  const [redCards, setRedCards] = useState({ home: 0, away: 0 });
  const [corners, setCorners] = useState({ home: 0, away: 0 });
  const [fouls, setFouls] = useState({ home: 0, away: 0 });
  const [timeouts, setTimeouts] = useState<{ home: number; away: number }>(
    matchData?.scores?.football?.timeouts || (matchData?.sport_type === "Ultimate Frisbee" ? { home: 2, away: 2 } : { home: 1, away: 1 })
  );
  const [pullingTeam, setPullingTeam] = useState<"home" | "away">(
    matchData?.scores?.football?.pulling_team === "away" ? "away" : "home"
  );
  const [turnovers, setTurnovers] = useState<{ home: number; away: number }>(
    matchData?.scores?.football?.turnovers || { home: 0, away: 0 }
  );
  const [rosters, setRosters] = useState<[RosterPlayer[], RosterPlayer[]]>([
    (matchData?.participants?.[0]?.players as RosterPlayer[]) || [],
    (matchData?.participants?.[1]?.players as RosterPlayer[]) || [],
  ]);

  useEffect(() => {
    setRosters([
      (matchData?.participants?.[0]?.players as RosterPlayer[]) || [],
      (matchData?.participants?.[1]?.players as RosterPlayer[]) || [],
    ]);
  }, [matchData?.participants]);
  const [pendingAttribution, setPendingAttribution] = useState<PendingAttribution | null>(null);
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [substitutionsUsed, setSubstitutionsUsed] = useState<{ home: number; away: number }>(
    matchData?.scores?.football?.substitutions_used || { home: 0, away: 0 }
  );
  const [enteredSubs, setEnteredSubs] = useState<{ home: string[]; away: string[] }>(
    matchData?.scores?.football?.entered_subs || { home: [], away: [] }
  );
  const [exitedSubs, setExitedSubs] = useState<{ home: string[]; away: string[] }>(
    matchData?.scores?.football?.exited_subs || { home: [], away: [] }
  );
  const [sentOffPlayers, setSentOffPlayers] = useState<{ home: string[]; away: string[] }>(
    matchData?.scores?.football?.sent_off || { home: [], away: [] }
  );

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const clockBaseElapsedRef = useRef<number>(
    typeof matchData?.scores?.football?.elapsed_seconds === "number"
      ? matchData.scores.football.elapsed_seconds
      : 0
  );

  const teamHome = matchData?.participants?.[0]?.name || "Home";
  const teamAway = matchData?.participants?.[1]?.name || "Away";

  const persistFootballState = async (
    updates: any,
    eventData?: Record<string, any>,
    idempotencyKey?: string,
    newStatus?: string
  ) => {
    const newGoals = updates.goals || goals;
    const newPeriod = updates.period || period;
    const newClockRunning = typeof updates.isClockRunning === "boolean" ? updates.isClockRunning : isClockRunning;
    const newElapsed =
      typeof updates.elapsedSeconds === "number"
        ? updates.elapsedSeconds
        : newClockRunning && clockStartedAt !== null
        ? clockBaseElapsedRef.current
        : elapsedSeconds;
    const newClockStartedAt =
      updates.clockStartedAt !== undefined
        ? updates.clockStartedAt
        : newClockRunning
        ? clockStartedAt ?? Date.now()
        : null;
    if (newClockStartedAt !== clockStartedAt) {
      clockBaseElapsedRef.current = newElapsed;
      setClockStartedAt(newClockStartedAt);
    }
    const newStoppage = typeof updates.stoppageMinutes === "number" ? updates.stoppageMinutes : stoppageMinutes;
    const newWentToExtraTime =
      typeof updates.wentToExtraTime === "boolean" ? updates.wentToExtraTime : wentToExtraTime;
    const newPenalties = updates.penalties || penalties;
    const newYellow = updates.yellowCards || yellowCards;
    const newRed = updates.redCards || redCards;
    const newCorners = updates.corners || corners;
    const newFouls = updates.fouls || fouls;
    const newTimeouts = updates.timeouts || timeouts;
    const newPullingTeam = updates.pullingTeam || pullingTeam;
    const newTurnovers = updates.turnovers || turnovers;

    const newScores = {
      ...matchData.scores,
      current: { home: newGoals.home, away: newGoals.away },
      goals: [newGoals.home, newGoals.away],
      football: {
        ...(matchData.scores?.football || {}),
        goals: [newGoals.home, newGoals.away],
        period: newPeriod,
        elapsed_seconds: newElapsed,
        is_clock_running: newClockRunning,
        clock_started_at: newClockStartedAt,
        stoppage_minutes: newStoppage,
        went_to_extra_time: newWentToExtraTime,
        penalties: newPenalties,
        yellow_cards: newYellow,
        red_cards: newRed,
        corners: newCorners,
        fouls: newFouls,
        substitutions_used: updates.substitutions_used || substitutionsUsed,
        entered_subs: updates.entered_subs || enteredSubs,
        exited_subs: updates.exited_subs || exitedSubs,
        sent_off: updates.sent_off || sentOffPlayers,
        ...(isUltimate
          ? {
              timeouts: newTimeouts,
              pulling_team: newPullingTeam,
              turnovers: newTurnovers,
            }
          : {}),
      },
    };

    if (eventData) {
      const { error } = await recordMatchEventAtomic(activeSupabase, {
        matchId: matchData.id,
        newScores,
        ...(newStatus ? { newStatus } : {}),
        eventData,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      });
      if (error) {
        toast.error(error.message || "Failed to save match event");
      }
    } else {
      const { error } = await activeSupabase
        .from("matches")
        .update({
          scores: newScores,
          updated_at: new Date().toISOString(),
        })
        .eq("id", matchData.id);
      if (error) {
        toast.error(error.message || "Failed to update match clock");
      }
    }
  };

  // Sync state when matchData updates via real-time
  useEffect(() => {
    if (matchData?.scores) {
      setGoals({
        home: matchData.scores.current?.home ?? matchData.scores.football?.goals?.[0] ?? 0,
        away: matchData.scores.current?.away ?? matchData.scores.football?.goals?.[1] ?? 0,
      });

      const fb = matchData.scores.football || {};
      const normalizedPeriod = fb.period ? normalizeFootballPeriod(fb.period) : period;
      if (fb.period) setPeriod(normalizedPeriod);
      const running = typeof fb.is_clock_running === "boolean" ? fb.is_clock_running : false;
      const startedAt = typeof fb.clock_started_at === "number" ? fb.clock_started_at : null;
      if (typeof fb.is_clock_running === "boolean") setIsClockRunning(running);
      setClockStartedAt(startedAt);
      const resolvedPeriod = normalizedPeriod;
      const resolvedStoppage = typeof fb.stoppage_minutes === "number" ? fb.stoppage_minutes : stoppageMinutes;
      const resolvedWentToExtra =
        typeof fb.went_to_extra_time === "boolean"
          ? fb.went_to_extra_time
          : wentToExtraTime || resolvedPeriod === "Prolongamento";
      if (typeof fb.went_to_extra_time === "boolean") setWentToExtraTime(fb.went_to_extra_time);
      if (fb.penalties) setPenalties(fb.penalties);
      const cap = isFutsal
        ? getFootballHalfCapSeconds(
            resolvedPeriod,
            halfMinutes,
            resolvedStoppage,
            resolvedWentToExtra || resolvedPeriod === "Prolongamento" ? extraTimeMinutes : 0
          )
        : null;
      if (typeof fb.elapsed_seconds === "number" || (running && startedAt)) {
        clockBaseElapsedRef.current = typeof fb.elapsed_seconds === "number" ? fb.elapsed_seconds : 0;
        const computed = computeFootballElapsedSeconds(fb, Date.now(), cap);
        setElapsedSeconds(computed);
        if (running && cap !== null && computed >= cap) {
          setIsClockRunning(false);
          setClockStartedAt(null);
          if (canEdit) {
            void persistFootballState({
              isClockRunning: false,
              elapsedSeconds: cap,
              clockStartedAt: null,
            });
          }
        }
      }
      if (typeof fb.stoppage_minutes === "number") setStoppageMinutes(fb.stoppage_minutes);
      if (fb.yellow_cards) setYellowCards(fb.yellow_cards);
      if (fb.red_cards) setRedCards(fb.red_cards);
      if (fb.corners) setCorners(fb.corners);
      if (fb.fouls) setFouls(fb.fouls);
      if (fb.timeouts) setTimeouts(fb.timeouts);
      if (fb.pulling_team === "home" || fb.pulling_team === "away") setPullingTeam(fb.pulling_team);
      if (fb.turnovers) setTurnovers(fb.turnovers);
    }
  }, [matchData?.scores]);

  const effectiveExtraMinutes =
    wentToExtraTime || period === "Prolongamento" ? extraTimeMinutes : 0;
  const halfCapSeconds = isFutsal
    ? getFootballHalfCapSeconds(
        period,
        halfMinutes,
        stoppageMinutes,
        effectiveExtraMinutes
      )
    : null;

  // Local Clock Logic: compute from wall-clock clockStartedAt so background-tab throttling never drifts
  useEffect(() => {
    if (!isClockRunning) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const syncFromWallClock = () => {
      if (typeof clockStartedAt !== "number") {
        setElapsedSeconds((prev) => prev + 1);
        return;
      }
      const next = computeFootballElapsedSeconds(
        {
          elapsed_seconds: clockBaseElapsedRef.current,
          is_clock_running: true,
          clock_started_at: clockStartedAt,
        },
        Date.now(),
        halfCapSeconds
      );
      setElapsedSeconds(next);
    };

    if (typeof clockStartedAt === "number") {
      syncFromWallClock();
    }
    timerRef.current = setInterval(syncFromWallClock, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncFromWallClock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", syncFromWallClock);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", syncFromWallClock);
    };
  }, [isClockRunning, clockStartedAt, halfCapSeconds]);

  // Auto-stop when reaching configured half + stoppage cap
  useEffect(() => {
    if (!isClockRunning || halfCapSeconds === null) return;
    if (elapsedSeconds >= halfCapSeconds) {
      setIsClockRunning(false);
      setClockStartedAt(null);
      if (elapsedSeconds !== halfCapSeconds) {
        setElapsedSeconds(halfCapSeconds);
      }
      if (canEdit) {
        void persistFootballState({
          isClockRunning: false,
          elapsedSeconds: halfCapSeconds,
          clockStartedAt: null,
        });
      }
    }
  }, [elapsedSeconds, isClockRunning, halfCapSeconds, canEdit]);

  const formatTime = formatFootballClock;

  const handleGoal = async (side: "home" | "away", delta: number = 1) => {
    if (!canEdit) return;
    playSound(delta < 0 ? "undo" : "tap");

    const newGoals = {
      ...goals,
      [side]: Math.max(0, goals[side] + delta),
    };
    setGoals(newGoals);

    if (delta > 0) {
      const eventData = { 
        type: "goal", 
        side,
        period,
        minute: Math.floor(elapsedSeconds / 60) + 1,
      };
      const eventKey = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined;
      const scorerLabel = side === "home" ? teamHome : teamAway;
      const nextPullingTeam = isUltimate ? side : pullingTeam;
      const reachedUltimateTarget = isUltimate && newGoals[side] === ultimateTarget;
      if (isUltimate) {
        setPullingTeam(side);
        if (reachedUltimateTarget) {
          setIsClockRunning(false);
          setClockStartedAt(null);
          toast.success(
            t("footballBoard.targetReachedToast", {
              team: scorerLabel,
              target: ultimateTarget,
            })
          );
        } else if (
          newGoals[side] === ultimateHalftime &&
          newGoals[side === "home" ? "away" : "home"] < ultimateHalftime
        ) {
          toast.info(
            t("footballBoard.halftimeReachedToast", {
              halftime: ultimateHalftime,
            })
          );
        } else {
          toast.success(`Score! ${scorerLabel}`);
        }
      } else {
        toast.success(`GOLO! ${scorerLabel}`);
      }
      if (isPro && eventKey) {
        setPendingAttribution({
          idempotencyKey: eventKey,
          side,
          label: isUltimate ? `Score! ${scorerLabel}` : `GOLO! ${scorerLabel}`,
        });
      }
      await persistFootballState(
        {
          goals: newGoals,
          ...(isUltimate ? { pullingTeam: nextPullingTeam } : {}),
          ...(reachedUltimateTarget ? { isClockRunning: false, clockStartedAt: null } : {}),
        },
        eventData,
        eventKey
      );
      if (reachedUltimateTarget) {
        setIsFinalizeModalOpen(true);
      }
    } else if (goals[side] > 0) {
      const eventData = {
        type: "correct_goal",
        side,
        period,
        minute: Math.floor(elapsedSeconds / 60) + 1,
      };
      await persistFootballState({ goals: newGoals }, eventData);
    } else {
      await persistFootballState({ goals: newGoals });
    }
  };

  const toggleClock = async () => {
    if (!canEdit) return;
    const nextRunningState = !isClockRunning;
    const nextStartedAt = nextRunningState ? Date.now() : null;
    clockBaseElapsedRef.current = elapsedSeconds;
    setIsClockRunning(nextRunningState);
    setClockStartedAt(nextStartedAt);

    await persistFootballState(
      {
        isClockRunning: nextRunningState,
        elapsedSeconds,
        clockStartedAt: nextStartedAt,
      },
      {
        type: "clock_toggle",
        is_running: nextRunningState,
        elapsed_seconds: elapsedSeconds,
        timer_started_at: nextStartedAt,
      },
      undefined,
      nextRunningState && matchData?.status === "scheduled" ? "ongoing" : undefined
    );
  };

  const changePeriod = async (newPeriod: string) => {
    if (!canEdit) return;
    setPeriod(newPeriod);

    // Auto-adjust default times and reset stoppage when starting a new half
    let newSeconds = elapsedSeconds;
    let nextStoppage = stoppageMinutes;
    let nextWentToExtraTime = wentToExtraTime;
    if (newPeriod === "1ª Parte" && elapsedSeconds === 0) {
      newSeconds = 0;
      nextStoppage = 0;
      nextWentToExtraTime = false;
    }
    if (newPeriod === "2ª Parte") {
      if (elapsedSeconds < halfMinutes * 60) newSeconds = halfMinutes * 60;
      nextStoppage = 0;
      if (isFutsal) {
        setFouls({ home: 0, away: 0 });
        setTimeouts({ home: 1, away: 1 });
      }
      if (isUltimate) {
        setTimeouts({ home: ultimateMaxTimeouts, away: ultimateMaxTimeouts });
      }
    }
    if (newPeriod === "Prolongamento") {
      if (elapsedSeconds < halfMinutes * 2 * 60) newSeconds = halfMinutes * 2 * 60;
      nextStoppage = 0;
      nextWentToExtraTime = true;
      if (isFutsal) {
        setFouls({ home: 0, away: 0 });
        setTimeouts({ home: 1, away: 1 });
      }
      if (isUltimate) {
        setTimeouts({ home: ultimateMaxTimeouts, away: ultimateMaxTimeouts });
      }
    }
    if (newPeriod === "Intervalo" || newPeriod === "Penáltis" || newPeriod === "Fim do Jogo") {
      setIsClockRunning(false);
    }

    clockBaseElapsedRef.current = newSeconds;
    setElapsedSeconds(newSeconds);
    if (nextStoppage !== stoppageMinutes) setStoppageMinutes(nextStoppage);
    if (nextWentToExtraTime !== wentToExtraTime) setWentToExtraTime(nextWentToExtraTime);

    const nextRunning =
      newPeriod === "Intervalo" || newPeriod === "Penáltis" || newPeriod === "Fim do Jogo"
        ? false
        : isClockRunning;
    // eslint-disable-next-line react-hooks/purity
    const nextStartedAt = nextRunning ? Date.now() : null;
    setClockStartedAt(nextStartedAt);

    await persistFootballState(
      {
        period: newPeriod,
        elapsedSeconds: newSeconds,
        stoppageMinutes: nextStoppage,
        wentToExtraTime: nextWentToExtraTime,
        isClockRunning: nextRunning,
        clockStartedAt: nextStartedAt,
      },
      {
        type: "period_change",
        period: newPeriod,
        elapsed_seconds: newSeconds,
      }
    );
    toast.info(`Período: ${newPeriod}`);
    if (newPeriod === "Fim do Jogo") {
      setIsFinalizeModalOpen(true);
    }
  };

  const handleCard = async (side: "home" | "away", cardType: "yellow" | "red") => {
    if (!canEdit) return;

    const teamLabel = side === "home" ? teamHome : teamAway;
    const eventKey = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined;

    const minute = Math.floor(elapsedSeconds / 60) + 1;
    const cardEventData = {
      type: "card",
      card: cardType,
      side,
      period,
      minute,
    };

    if (cardType === "yellow") {
      const updated = { ...yellowCards, [side]: yellowCards[side] + 1 };
      setYellowCards(updated);
      await persistFootballState({ yellowCards: updated }, cardEventData, eventKey);
      toast.warning(`Cartão Amarelo para ${teamLabel}`);
    } else {
      const updated = { ...redCards, [side]: redCards[side] + 1 };
      setRedCards(updated);
      await persistFootballState({ redCards: updated }, cardEventData, eventKey);
      toast.error(`CARTÃO VERMELHO para ${teamLabel}!`);
    }

    if (isPro && eventKey) {
      setPendingAttribution({
        idempotencyKey: eventKey,
        side,
        kind: "card",
        card: cardType,
        label:
          cardType === "yellow"
            ? t("footballBoard.yellowCardTeam", { team: teamLabel })
            : t("footballBoard.redCardTeam", { team: teamLabel }),
      });
    }
  };

  const handleStat = async (side: "home" | "away", statType: "corner" | "foul") => {
    if (!canEdit) return;
    const minute = Math.floor(elapsedSeconds / 60) + 1;

    if (statType === "corner") {
      const updated = { ...corners, [side]: corners[side] + 1 };
      setCorners(updated);
      await persistFootballState(
        { corners: updated },
        { type: "corner", side, period, minute }
      );
    } else {
      const updated = { ...fouls, [side]: fouls[side] + 1 };
      setFouls(updated);
      await persistFootballState(
        { fouls: updated },
        { type: "foul", side, period, minute }
      );
    }
  };

  const handleFinalizeMatch = () => {
    if (!canEdit) return;
    setIsFinalizeModalOpen(true);
  };

  const confirmFinalizeMatch = async () => {
    if (!canEdit) return;
    setIsFinalizeModalOpen(false);
    setIsClockRunning(false);
    setClockStartedAt(null);
    setPeriod("Fim do Jogo");
    const finalCap = getFootballHalfCapSeconds(
      "Fim do Jogo",
      halfMinutes,
      stoppageMinutes,
      wentToExtraTime ? extraTimeMinutes : 0
    );
    const finalElapsed = finalCap !== null ? Math.min(elapsedSeconds, finalCap) : elapsedSeconds;
    setElapsedSeconds(finalElapsed);
    await persistFootballState({
      period: "Fim do Jogo",
      elapsedSeconds: finalElapsed,
      isClockRunning: false,
      clockStartedAt: null,
    });
    const { error } = await recordMatchEventAtomic(activeSupabase, {
      matchId: matchData.id,
      newStatus: "completed",
      eventData: {
        type: "match_finished",
      },
    });

    if (!error) {
      toast.success(translations.scoreboard.football.matchFinishedToast);
    } else {
      toast.error(error.message || "Failed to finish match");
    }
  };

  const handlePenaltyShootout = async (side: "home" | "away", delta: number) => {
    if (!canEdit) return;
    const nextVal = Math.max(0, penalties[side] + delta);
    if (nextVal === penalties[side]) return;
    const updated = { ...penalties, [side]: nextVal };
    setPenalties(updated);
    await persistFootballState({ penalties: updated });
  };

  const handleUltimateTimeout = async (side: "home" | "away") => {
    if (!canEdit || timeouts[side] <= 0) return;
    playSound("tap");
    const updated = { ...timeouts, [side]: Math.max(0, timeouts[side] - 1) };
    setTimeouts(updated);
    await persistFootballState({ timeouts: updated });
    toast.info(
      t("footballBoard.timeoutRemaining", {
        team: side === "home" ? teamHome : teamAway,
        left: updated[side],
      })
    );
  };

  const handleUltimateTurnover = async (side: "home" | "away") => {
    if (!canEdit) return;
    playSound("tap");
    const updated = { ...turnovers, [side]: turnovers[side] + 1 };
    setTurnovers(updated);
    await persistFootballState({ turnovers: updated });
  };

  const handleTogglePull = async (side: "home" | "away") => {
    if (!canEdit || !isUltimate) return;
    setPullingTeam(side);
    await persistFootballState({ pullingTeam: side });
  };

  const renderTeamColumn = (side: "home" | "away") => {
    const isHome = side === "home";
    const teamName = isHome ? teamHome : teamAway;
    const teamGoals = isHome ? goals.home : goals.away;
    const teamPenalties = isHome ? penalties.home : penalties.away;
    const showPenaltiesPill =
      !isUltimate && (period === "Penáltis" || penalties.home > 0 || penalties.away > 0);
    const teamYellows = isHome ? yellowCards.home : yellowCards.away;
    const teamReds = isHome ? redCards.home : redCards.away;
    const teamCorners = isHome ? corners.home : corners.away;
    const teamFouls = isHome ? fouls.home : fouls.away;
    const isPulling = pullingTeam === side;

    return (
      <ScoreboardTeamColumn
        teamName={teamName}
        subLabel={
          isUltimate ? (
            <button
              type="button"
              onClick={() => handleTogglePull(side)}
              disabled={!canEdit}
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                canEdit ? "cursor-pointer" : "cursor-default"
              } ${
                isPulling
                  ? "bg-surface-container-high border-outline text-text-primary"
                  : "bg-transparent border-transparent text-text-muted hover:text-text-secondary"
              }`}
              title={
                isPulling
                  ? t("footballBoard.teamPulling")
                  : t("footballBoard.clickSetPulling")
              }
            >
              {isPulling && <span className="w-1.5 h-1.5 rounded-full bg-text-primary" />}
              <span>{isPulling ? translations.scoreboard.football.pulling : translations.scoreboard.football.offense}</span>
            </button>
          ) : (
            <span className="inline-flex items-center text-text-muted text-xs font-medium px-2 py-0.5">
              {isHome ? translations.scoreboard.football.home : translations.scoreboard.football.away}
            </span>
          )
        }
        score={teamGoals}
        pills={
          isUltimate ? (
            <>
              <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-medium">
                TO:{" "}
                <span className="font-digital text-sm compact:text-xs text-text-primary">
                  {timeouts[side]}/{ultimateMaxTimeouts}
                </span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-medium">
                {translations.scoreboard.football.turnovers}:{" "}
                <span className="font-digital text-sm compact:text-xs text-text-primary">
                  {turnovers[side]}
                </span>
              </span>
            </>
          ) : (
          <>
            {teamYellows > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium flex items-center gap-1">
                <span className="w-2 h-3 bg-amber-400 rounded-xs inline-block" />
                <span className="font-digital text-sm compact:text-xs">{teamYellows}</span>
              </span>
            )}
            {teamReds > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium flex items-center gap-1">
                <span className="w-2 h-3 bg-rose-500 rounded-xs inline-block" />
                <span className="font-digital text-sm compact:text-xs">{teamReds}</span>
              </span>
            )}
            <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-medium">
              {translations.scoreboard.football.corners}: <span className="font-digital text-sm compact:text-xs text-text-primary">{teamCorners ?? 0}</span>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-medium">
              {translations.scoreboard.foulsShort} <span className="font-digital text-sm compact:text-xs text-text-primary">{teamFouls ?? 0}</span>
            </span>
            {isFutsal && teamFouls >= 5 && (
              <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-400 border border-rose-500/40 font-semibold text-[11px]">
                {translations.scoreboard.football.foulsBonus10m}
              </span>
            )}
            {showPenaltiesPill && (
              <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-medium">
                Pen:{" "}
                <span className="font-digital text-sm compact:text-xs text-text-primary">{teamPenalties}</span>
              </span>
            )}
          </>
          )
        }
      />
    );
  };

  const renderTeamActions = (side: "home" | "away") => {
    const teamGoals = side === "home" ? goals.home : goals.away;
    return (
      <div className="flex flex-col items-center gap-2 landscape-compact:gap-1 w-full mt-3 landscape-compact:mt-0">
        <div className="flex landscape-compact:flex-col items-center gap-2 landscape-compact:gap-1 w-full landscape-compact:w-auto">
          <ScoreboardActionButton
            variant="primary"
            onClick={() => handleGoal(side, 1)}
            className="flex-1"
            title={isUltimate ? translations.scoreboard.football.plusScore : translations.scoreboard.football.plusGoal}
          >
            <span className="material-symbols-outlined text-[14px] landscape-compact:text-[13px]" aria-hidden="true">add</span>
            <span className="landscape-compact:hidden">
              {isUltimate ? translations.scoreboard.football.plusScore : translations.scoreboard.football.plusGoal}
            </span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">
              {isUltimate ? translations.scoreboard.football.pointShort : translations.scoreboard.football.goalShort}
            </span>
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => handleGoal(side, -1)}
            disabled={teamGoals <= 0}
            title={translations.scoreboard.undo}
          >
            <span className="material-symbols-outlined text-[14px] landscape-compact:text-[13px]" aria-hidden="true">undo</span>
            <span>{translations.scoreboard.undo}</span>
          </ScoreboardActionButton>
        </div>

        {period === "Penáltis" && (
          <div className="flex items-center gap-2 w-full">
            <ScoreboardActionButton
              variant="secondary"
              onClick={() => handlePenaltyShootout(side, 1)}
              className="flex-1"
            >
              +1 {translations.scoreboard.football.penaltyLabel}
            </ScoreboardActionButton>
            <ScoreboardActionButton
              variant="secondary"
              onClick={() => handlePenaltyShootout(side, -1)}
              disabled={penalties[side] <= 0}
            >
              -1
            </ScoreboardActionButton>
          </div>
        )}

        {isUltimate ? (
          <div className="grid grid-cols-2 landscape-compact:grid-cols-1 gap-1.5 landscape-compact:gap-1 w-full landscape-compact:w-auto">
            <ScoreboardActionButton
              variant="secondary"
              onClick={() => handleUltimateTurnover(side)}
              title="+ Turnover"
            >
              <span className="landscape-compact:hidden inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">repeat</span>
                + Turnover
              </span>
              <span className="hidden landscape-compact:inline-flex landscape-compact:flex-col landscape-compact:items-center landscape-compact:leading-none gap-0.5" aria-hidden="true">
                <span className="material-symbols-outlined text-[14px]">repeat</span>
                <span className="text-[9px]">{translations.scoreboard.football.turnoverShort}</span>
              </span>
            </ScoreboardActionButton>
            <ScoreboardActionButton
              variant="secondary"
              onClick={() => handleUltimateTimeout(side)}
              disabled={timeouts[side] <= 0}
              title={t("footballBoard.timeoutLabel")}
            >
              <span className="landscape-compact:hidden inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">timer</span>
                TO ({timeouts[side]})
              </span>
              <span className="hidden landscape-compact:inline-flex landscape-compact:flex-col landscape-compact:items-center landscape-compact:leading-none gap-0.5" aria-hidden="true">
                <span className="material-symbols-outlined text-[14px]">timer</span>
                <span className="text-[9px]">{translations.scoreboard.football.timeoutShortLabel}</span>
              </span>
            </ScoreboardActionButton>
          </div>
        ) : (
        <div className="grid grid-cols-4 landscape-compact:grid-cols-1 gap-1.5 landscape-compact:gap-1 w-full landscape-compact:w-auto">
          <ScoreboardActionButton
            variant="warning"
            onClick={() => handleCard(side, "yellow")}
            title={translations.scoreboard.football.yellowCard}
          >
            <span className="landscape-compact:hidden">{translations.scoreboard.football.yellowCard}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">{translations.scoreboard.football.ycShort}</span>
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="danger"
            onClick={() => handleCard(side, "red")}
            title={translations.scoreboard.football.redCard}
          >
            <span className="landscape-compact:hidden">{translations.scoreboard.football.redCard}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">{translations.scoreboard.football.rcShort}</span>
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => handleStat(side, "corner")}
            title={translations.scoreboard.football.plusCorner}
          >
            <span className="landscape-compact:hidden">{translations.scoreboard.football.plusCorner}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">+C</span>
          </ScoreboardActionButton>
          <ScoreboardActionButton
            variant="secondary"
            onClick={() => handleStat(side, "foul")}
            title={translations.scoreboard.football.plusFoul}
          >
            <span className="landscape-compact:hidden">{translations.scoreboard.football.plusFoul}</span>
            <span className="hidden landscape-compact:inline" aria-hidden="true">+F</span>
          </ScoreboardActionButton>
        </div>
        )}
      </div>
    );
  };

  const handleStatsInfo = () => {
    if (!isPro) {
      toast.info(t("footballBoard.proStatsUnavailable"));
      return;
    }
    toast.info(t("footballBoard.proStatsActive"));
  };

  const renderStatsButton = (compact = false) => (
    <button
      type="button"
      onClick={handleStatsInfo}
      title={
        isPro
          ? t("footballBoard.proStatsActiveTitle")
          : t("footballBoard.proStatsTitle")
      }
      className={`${
        compact ? "h-7 px-2 text-[11px]" : "h-8 px-2.5 text-xs"
      } rounded-lg border font-medium flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
        isPro
          ? "bg-text-primary text-surface-container-lowest border-text-primary"
          : "bg-surface-container-high hover:bg-surface-container-highest border-outline-variant text-text-secondary hover:text-text-primary"
      }`}
    >
      <span className="material-symbols-outlined text-[14px]">
        {isPro ? "analytics" : "lock"}
      </span>
      <span className={compact ? "hidden sm:inline" : ""}>
        {isPro ? "Stats: ON" : "Stats"}
      </span>
    </button>
  );

  const periodOptions = [
    { short: translations.scoreboard.football.firstHalf, value: "1ª Parte" },
    { short: locale === "pt" ? "Intervalo" : locale === "es" ? "Desc." : "HT", value: "Intervalo" },
    { short: translations.scoreboard.football.secondHalf, value: "2ª Parte" },
    ...(tieBreaker === "extra_time" ||
    tieBreaker === "extra_time_and_penalties" ||
    wentToExtraTime ||
    period === "Prolongamento"
      ? [{ short: locale === "pt" ? "Prol." : locale === "es" ? "Prór." : "ET", value: "Prolongamento" }]
      : []),
    ...(tieBreaker === "penalties" ||
    tieBreaker === "extra_time_and_penalties" ||
    period === "Penáltis" ||
    penalties.home > 0 ||
    penalties.away > 0
      ? [{ short: locale === "pt" ? "Penáltis" : locale === "es" ? "Pen." : "Pens", value: "Penáltis" }]
      : []),
    { short: t("footballBoard.periodFinalShort"), value: "Fim do Jogo" },
  ];

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col items-center flex-1 min-h-0">
      {/* Top Banner / Match Info */}
      <ScoreboardHeader
        sportType={sportType}
        sportLabel={getSportTranslation(sportType, t)}
        eventName={getMatchEventName(matchData) || translations.match.singleMatch}
        teamHome={teamHome}
        teamAway={teamAway}
        rightSlot={
          <div className="flex items-center gap-2">
            {canEdit && renderStatsButton(false)}
            <div className="flex items-center gap-1 bg-surface-container-high p-1 rounded-lg border border-outline-variant">
            {periodOptions.map(({ short, value }) => (
              <button
                key={value}
                type="button"
                onClick={() => changePeriod(value)}
                disabled={!canEdit}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  period === value
                    ? "bg-surface-container text-text-primary shadow-sm border border-outline-variant"
                    : "text-text-muted hover:text-text-primary"
                } ${!canEdit ? "cursor-default" : "cursor-pointer"}`}
              >
                {short}
              </button>
            ))}
            </div>
          </div>
        }
      />

      {/* Non-blocking Goal Scorer / Assist Bar */}
      {canEdit && (
        <ScoreAttributionBar
          matchId={matchData.id}
          sportType={matchData?.sport_type || "Football"}
          pending={pendingAttribution}
          players={
            pendingAttribution
              ? getEligibleScorerPlayers(
                  rosters[pendingAttribution.side === "home" ? 0 : 1],
                  enteredSubs[pendingAttribution.side]
                )
              : []
          }
          onDismiss={() => setPendingAttribution(null)}
          onAttributed={(p, playerName) => {
            if (p.kind === "card" && p.card === "red") {
              const nextSentOff = {
                ...sentOffPlayers,
                [p.side]: Array.from(new Set([...sentOffPlayers[p.side], playerName])),
              };
              setSentOffPlayers(nextSentOff);
              void persistFootballState({ sent_off: nextSentOff });
            }
          }}
          onPlayerAdded={(side, player) => {
            const teamIdx = side === "home" ? 0 : 1;
            const nextList = [...rosters[teamIdx], player].slice(0, 30);
            setRosters((prev) => (teamIdx === 0 ? [nextList, prev[1]] : [prev[0], nextList]));
            activeSupabase.rpc("update_match_rosters", {
              p_match_id: matchData.id,
              p_team_index: teamIdx,
              p_players: nextList,
            });
          }}
        />
      )}

      {/* Main Scoreboard Display (3 Columns) */}
      <ScoreboardMainCard
        compactHeader={{
          sportType,
          sportLabel: getSportTranslation(sportType, t),
          eventName: getMatchEventName(matchData) || translations.match.singleMatch,
          statusBadge: formatFootballPeriodLabel(period, locale),
          statusSlot: canEdit ? (() => {
            const halfCap =
              sportType !== "Futsal" && sportType !== "Ultimate Frisbee"
                ? period === "1ª Parte" || period === "1st Half"
                  ? 45 * 60
                  : period === "2ª Parte" || period === "2nd Half"
                  ? 90 * 60
                  : null
                : sportType === "Futsal"
                ? period === "1ª Parte" || period === "1st Half"
                  ? halfMinutes * 60
                  : period === "2ª Parte" || period === "2nd Half"
                  ? halfMinutes * 2 * 60
                  : null
                : null;
            const highlightPeriod = halfCap !== null && elapsedSeconds >= halfCap;
            return (
              <div className="relative flex items-center shrink-0">
                <select
                  value={period}
                  onChange={(e) => changePeriod(e.target.value)}
                  aria-label={translations.scoreboard.football.changePeriod}
                  className={`h-7 pl-2 pr-6 rounded-lg border text-[11px] font-medium appearance-none cursor-pointer outline-none transition-colors ${
                    highlightPeriod
                      ? "bg-amber-500/20 border-amber-400/70 text-amber-300"
                      : "bg-surface-container-high hover:bg-surface-container-highest border-outline-variant text-text-primary"
                  }`}
                >
                  {periodOptions.map(({ value }) => (
                    <option key={value} value={value}>
                      {formatFootballPeriodLabel(value, locale)}
                    </option>
                  ))}
                </select>
                <span
                  aria-hidden="true"
                  className={`material-symbols-outlined text-[14px] pointer-events-none absolute right-1 ${
                    highlightPeriod ? "text-amber-300" : "text-text-muted"
                  }`}
                >
                  expand_more
                </span>
              </div>
            );
          })() : undefined,
          extraActions: canEdit ? renderStatsButton(true) : undefined,
          onFinish: canEdit ? handleFinalizeMatch : undefined,
        }}
        left={renderTeamColumn("home")}
        leftActions={canEdit ? renderTeamActions("home") : undefined}
        center={
          <div className="flex flex-col items-center text-center order-1 md:order-2 py-4 compact:py-0">
            <span className="text-xs font-medium text-text-muted mb-1.5">
              {formatFootballPeriodLabel(period, locale)}
            </span>

            {/* Match Clock */}
            {(() => {
              const regulationEndSeconds =
                !isFutsal && !isUltimate
                  ? period === "1ª Parte" || period === "1st Half"
                    ? 45 * 60
                    : period === "2ª Parte" || period === "2nd Half"
                    ? 90 * 60
                    : null
                  : null;
              const isInStoppageTime =
                regulationEndSeconds !== null && elapsedSeconds > regulationEndSeconds;
              const extraSecs = isInStoppageTime ? elapsedSeconds - regulationEndSeconds : 0;
              const extraLabel = `+${Math.floor(extraSecs / 60)}:${(extraSecs % 60)
                .toString()
                .padStart(2, "0")}`;

              return (
                <div className="flex items-center gap-3 my-2">
                  <div
                    onClick={toggleClock}
                    className={`text-3xl md:text-4xl font-digital py-2 px-6 rounded-xl bg-surface-container-high border tracking-wide cursor-pointer select-none flex flex-col items-center ${
                      isInStoppageTime
                        ? "text-amber-400 border-amber-400/40"
                        : "text-text-primary border-outline-variant"
                    }`}
                    title="Clique para Iniciar/Pausar o Cronómetro"
                  >
                    <span>
                      {isFutsal
                        ? formatTime(
                            Math.max(
                              0,
                              (period === "2ª Parte"
                                ? halfMinutes * 2 * 60
                                : period === "Prolongamento"
                                ? (halfMinutes * 2 + extraTimeMinutes) * 60
                                : halfMinutes * 60) - elapsedSeconds
                            )
                          )
                        : isInStoppageTime && regulationEndSeconds !== null
                        ? formatTime(regulationEndSeconds)
                        : formatTime(elapsedSeconds)}
                    </span>
                    {isInStoppageTime && (
                      <span className="text-xs font-mono text-amber-400 mt-0.5 tabular-nums">
                        {extraLabel}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Stoppage Time / Ultimate Target Badge */}
            {isUltimate ? (
              <span
                className={`mt-1 text-[11px] font-mono px-2.5 py-0.5 rounded-md border tabular-nums ${
                  Math.max(goals.home, goals.away) >= ultimateTarget
                    ? "bg-text-primary text-surface-container-lowest border-text-primary font-semibold"
                    : "text-text-secondary bg-surface-container-high border-outline-variant"
                }`}
              >
                {Math.max(goals.home, goals.away) >= ultimateTarget
                  ? t("footballBoard.targetReachedFinal", { target: ultimateTarget })
                  : t("footballBoard.firstToHt", {
                      target: ultimateTarget,
                      halftime: ultimateHalftime,
                    })}
              </span>
            ) : (
              stoppageMinutes > 0 && (
                <span className="mt-1 text-xs font-digital text-text-secondary bg-surface-container-high px-2.5 py-0.5 rounded-md border border-outline-variant">
                  {translations.scoreboard.football.stoppageShort.replace("{min}", String(stoppageMinutes))}
                </span>
              )
            )}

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
                  {isClockRunning ? translations.scoreboard.football.pauseClock : translations.scoreboard.football.startClock}
                </button>

                {!isFutsal && !isUltimate && (
                  <button
                    onClick={() => {
                      const nextStoppage = (stoppageMinutes + 1) % 10;
                      setStoppageMinutes(nextStoppage);
                      persistFootballState({ stoppageMinutes: nextStoppage });
                    }}
                    className="h-8 px-2.5 bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary text-xs font-medium rounded-lg border border-outline-variant transition-colors cursor-pointer"
                    title="Ajustar Minutos de Compensação"
                  >
                    +1m
                  </button>
                )}

                <button
                  onClick={() => {
                    const baseSecs = period === "2ª Parte" ? halfMinutes * 60 : 0;
                    const nextStartedAt = isClockRunning ? Date.now() : null;
                    clockBaseElapsedRef.current = baseSecs;
                    setElapsedSeconds(baseSecs);
                    setClockStartedAt(nextStartedAt);
                    persistFootballState({
                      elapsedSeconds: baseSecs,
                      clockStartedAt: nextStartedAt,
                    });
                  }}
                  className="h-8 px-2.5 bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary rounded-lg border border-outline-variant transition-colors cursor-pointer flex items-center justify-center"
                  title="Repor Tempo Base"
                >
                  <span className="material-symbols-outlined text-[15px]">restart_alt</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsSubModalOpen(true)}
                  className="h-8 px-2.5 bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary rounded-lg border border-outline-variant transition-colors cursor-pointer flex items-center gap-1 text-xs font-medium"
                  title={translations.scoreboard.attribution.logSub}
                >
                  <span className="material-symbols-outlined text-[15px]">swap_horiz</span>
                  <span>Sub</span>
                </button>
              </div>
            )}
          </div>
        }
        right={renderTeamColumn("away")}
        rightActions={canEdit ? renderTeamActions("away") : undefined}
      />

      {/* Match Statistics & Summary Table */}
      <ScoreboardSummaryCard title={translations.scoreboard.football.matchStats}>
        <div className="overflow-x-auto">
          <table className="w-full text-center text-sm">
            <thead>
              <tr className="border-b border-outline-variant text-text-muted text-xs font-medium">
                <th className="py-2.5 px-4 text-left">{translations.common.team}</th>
                {isUltimate ? (
                  <>
                    <th className="py-2.5 px-3">{translations.common.score}</th>
                    <th className="py-2.5 px-3">{translations.scoreboard.football.timeoutsLeft}</th>
                    <th className="py-2.5 px-3">{translations.scoreboard.football.turnovers}</th>
                  </>
                ) : (
                  <>
                    <th className="py-2.5 px-3">{translations.scoreboard.football.goalsHeader}</th>
                    <th className="py-2.5 px-3">{translations.scoreboard.football.yellowCard}</th>
                    <th className="py-2.5 px-3">{translations.scoreboard.football.redCard}</th>
                    <th className="py-2.5 px-3">{translations.scoreboard.football.corners}</th>
                    <th className="py-2.5 px-3">{translations.scoreboard.football.fouls}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant font-digital text-base">
              <tr>
                <td className="py-3 px-4 text-left font-sans text-text-primary font-medium">
                  {teamHome}
                </td>
                <td className="py-3 px-3 text-text-primary font-semibold text-lg">{goals.home}</td>
                {isUltimate ? (
                  <>
                    <td className="py-3 px-3 text-text-secondary">
                      {timeouts.home}/{ultimateMaxTimeouts}
                    </td>
                    <td className="py-3 px-3 text-text-secondary">{turnovers.home}</td>
                  </>
                ) : (
                  <>
                    <td className="py-3 px-3 text-text-secondary">{yellowCards.home}</td>
                    <td className="py-3 px-3 text-text-secondary">{redCards.home}</td>
                    <td className="py-3 px-3 text-text-secondary">{corners.home}</td>
                    <td className="py-3 px-3 text-text-secondary">{fouls.home}</td>
                  </>
                )}
              </tr>
              <tr>
                <td className="py-3 px-4 text-left font-sans text-text-primary font-medium">
                  {teamAway}
                </td>
                <td className="py-3 px-3 text-text-primary font-semibold text-lg">{goals.away}</td>
                {isUltimate ? (
                  <>
                    <td className="py-3 px-3 text-text-secondary">
                      {timeouts.away}/{ultimateMaxTimeouts}
                    </td>
                    <td className="py-3 px-3 text-text-secondary">{turnovers.away}</td>
                  </>
                ) : (
                  <>
                    <td className="py-3 px-3 text-text-secondary">{yellowCards.away}</td>
                    <td className="py-3 px-3 text-text-secondary">{redCards.away}</td>
                    <td className="py-3 px-3 text-text-secondary">{corners.away}</td>
                    <td className="py-3 px-3 text-text-secondary">{fouls.away}</td>
                  </>
                )}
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
        message={t("footballBoard.finishConfirmMessage", {
          sport: getSportTranslation(sportType, t),
        })}
        confirmText={translations.scoreboard.endMatch}
        cancelText={t("common.cancel")}
        isDanger
      />

      <SubstitutionModal
        isOpen={isSubModalOpen}
        onClose={() => setIsSubModalOpen(false)}
        teamNames={[teamHome, teamAway]}
        rosters={rosters}
        maxSubstitutions={
          matchData?.settings?.max_substitutions ??
          matchData?.tournaments?.settings?.default?.max_substitutions ??
          null
        }
        substitutionsUsed={substitutionsUsed}
        enteredSubs={enteredSubs}
        exitedSubs={exitedSubs}
        sentOffPlayers={sentOffPlayers}
        onSubmit={(side, playerOut, playerIn) => {
          const minute = Math.floor(elapsedSeconds / 60) + 1;
          const nextSubs = { ...substitutionsUsed, [side]: substitutionsUsed[side] + 1 };
          const nextEntered = {
            ...enteredSubs,
            [side]: Array.from(new Set([...enteredSubs[side], playerIn])),
          };
          const nextExited = {
            ...exitedSubs,
            [side]: Array.from(new Set([...exitedSubs[side], playerOut])),
          };
          setSubstitutionsUsed(nextSubs);
          setEnteredSubs(nextEntered);
          setExitedSubs(nextExited);
          void persistFootballState(
            {
              substitutions_used: nextSubs,
              entered_subs: nextEntered,
              exited_subs: nextExited,
            },
            {
              type: "substitution",
              side,
              period,
              minute,
              player_out: playerOut,
              player_in: playerIn,
            }
          );
        }}
      />
    </div>
  );
}
