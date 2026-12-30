"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import { findMatchScheduleConflicts } from "@/lib/tournaments/scheduleConflicts";
import RuleModal from "@/components/RuleModal";
import ConfirmationModal from "@/components/ConfirmationModal";
import SportIcon from "@/components/SportIcon";
import { countSetsWon, extractSetsData } from "@/lib/scoring/sets";
import {
  computeFootballElapsedSeconds,
  formatFootballClock,
  getFootballHalfCapSeconds,
} from "@/lib/scoring/footballClock";
import { formatTeamOrPlayerName, formatVersusTitle } from "@/lib/utils/formatName";
import { getMatchEventName } from "@/lib/utils/matchEventName";
import { SportFavoriteButton } from "@/components/FollowButton";
import { useTranslation, getSportTranslation } from "@/lib/i18n";
import MatchAtmosphereBackground from "@/components/match/MatchAtmosphereBackground";
import StreamOverlayModal from "@/components/match/StreamOverlayModal";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import ShareQrModal from "@/components/ShareQrModal";
import ReportModal from "@/components/ReportModal";
import { useBlockedUsers } from "@/lib/hooks/useBlockedUsers";
import RosterModal from "@/components/RosterModal";
import SpiritScoreCard from "@/components/scoreboard/SpiritScoreCard";
import { EventAttributionModal, type EditableGoalEvent } from "@/components/scoreboard/ScoreAttributionBar";
import { computeMatchStats, computePlayerStats } from "@/lib/stats/computeMatchStats";
import {
  extractEnteredSubNames,
  getEligibleScorerPlayers,
  isTeamRosterSport,
  splitRosterByRole,
  getDefaultMaxSubstitutions,
  type RosterPlayer,
} from "@/lib/rosters/roster";
import { getDefaultTournamentRules, isGoalBasedSport, isRacketGameSport, isRallySetSport } from "@/lib/sports";

const getStatusTranslation = (status: string, t: (key: string, p?: any) => string) => {
  switch (status) {
    case "completed":
      return t("status.completed");
    case "ongoing":
      return t("status.live");
    case "scheduled":
    case "pending":
      return t("status.scheduled");
    case "cancelled":
      return t("status.cancelled");
    case "abandoned":
      return t("status.abandoned");
    default:
      return status;
  }
};

const getInitials = (name?: string) => {
  if (!name) return "?";
  const cleaned = name.replace(/\(.+?\)/g, "").trim();
  if (!cleaned) return "?";
  return cleaned
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .join("")
    .slice(0, 2)
    .toUpperCase();
};

const ScoreProgressionRow = ({
  points,
  ralliesHistory,
  timeoutEvents = [],
  teamAName = "Team 1",
  teamBName = "Team 2",
  locale = "en",
}: {
  points: string[];
  ralliesHistory: any[];
  timeoutEvents?: any[];
  teamAName?: string;
  teamBName?: string;
  locale?: string;
}) => {
  const { t } = useTranslation();
  const entries = points.map((pt, idx) => ({
    kind: "rally" as const,
    pt,
    rally: ralliesHistory[idx],
    order: idx,
  }));

  const timelineItems: Array<
    | { kind: "rally"; pt: string; rally: any; order: number }
    | { kind: "timeout"; side: string; scoreLabel: string; order: number }
  > = [...entries];

  for (const ev of timeoutEvents) {
    const d = ev?.event_data || {};
    const sa = d.score_after;
    const scoreLabel =
      sa && typeof sa === "object"
        ? `${sa.home ?? 0} - ${sa.away ?? 0}`
        : typeof sa === "string"
        ? sa
        : "";
    // Match the rally with the same score, or place at the end (newest)
    const matchIdx = scoreLabel
      ? entries.findIndex((e) => {
          const [rh, ra] = e.pt.split("-").map((v) => v.trim());
          return `${rh} - ${ra}` === scoreLabel;
        })
      : -1;
    timelineItems.push({
      kind: "timeout",
      side: d.side || "home",
      scoreLabel: scoreLabel || "TO",
      order: matchIdx >= 0 ? matchIdx + 0.5 : entries.length + 0.5,
    });
  }

  const reversed = [...timelineItems].sort((a, b) => b.order - a.order);
  const tagCounts = entries.reduce((acc: Record<string, number>, { rally }) => {
    const tag = rally?.stat_tag || rally?.tag;
    if (tag) acc[tag] = (acc[tag] || 0) + 1;
    return acc;
  }, {});
  const tagEntries = Object.entries(tagCounts);

  return (
    <div>
      {tagEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {tagEntries.map(([tag, count]) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-md bg-surface-container-high border border-outline-variant text-[11px] font-medium text-text-secondary tabular-nums"
            >
              {tag}: {count}
            </span>
          ))}
        </div>
      )}
      <div className="max-h-72 overflow-y-auto pr-1">
      {reversed.map((item, revIdx) => {
        const isFirst = revIdx === 0;
        const isLast = revIdx === reversed.length - 1;

        if (item.kind === "timeout") {
          const toTeam = item.side === "away" ? teamBName : teamAName;
          return (
            <div key={`to-${revIdx}`} className="flex items-stretch gap-3 min-h-[38px]">
              <div className="w-14 shrink-0 flex items-center justify-end font-digital tabular-nums text-xs text-text-muted">
                {item.scoreLabel}
              </div>
              <div className="w-3.5 shrink-0 flex flex-col items-center">
                <div className={`w-px flex-1 ${isFirst ? "bg-transparent" : "bg-outline-variant/60"}`} />
                <div className="w-2 h-2 rounded-full shrink-0 border border-text-secondary bg-surface-container" />
                <div className={`w-px flex-1 ${isLast ? "bg-transparent" : "bg-outline-variant/60"}`} />
              </div>
              <div className="flex-1 min-w-0 py-1.5 flex flex-col justify-center">
                <span className="text-xs font-medium text-text-secondary leading-snug">
                  {t("matchDetail.timeout")} · {toTeam}
                </span>
              </div>
            </div>
          );
        }

        const { pt, rally } = item;
        const [rawH, rawA] = pt.split("-").map((v) => Number(v.trim()));
        const h = Number.isFinite(rawH) ? rawH : Number(rally?.score_after?.home ?? 0);
        const a = Number.isFinite(rawA) ? rawA : Number(rally?.score_after?.away ?? 0);
        const winnerSide =
          rally?.winner ?? rally?.scoring_side ?? (rally?.side === "away" ? 1 : 0);
        const winnerName = rally ? (winnerSide === 1 ? teamBName : teamAName) : null;
        const isTied = h === a && h > 0;
        const isDeuce = isTied && h >= 24;
        const statTag = rally?.stat_tag || rally?.tag;
        const headlinePrefix = isDeuce
          ? t("matchDetail.deucePrefix")
          : isTied
          ? t("matchDetail.tiedPrefix")
          : "";
        const subLabel = rally
          ? rally.is_sideout
            ? "Side-out"
            : t("matchDetail.servicePoint")
          : null;

        return (
          <div key={revIdx} className="flex items-stretch gap-3 min-h-[40px]">
            <div className="w-14 shrink-0 flex items-center justify-end font-digital tabular-nums text-xs text-text-primary">
              {h} - {a}
            </div>
            <div className="w-3.5 shrink-0 flex flex-col items-center">
              <div
                className={`w-px flex-1 ${
                  isFirst ? "bg-transparent" : "bg-outline-variant/60"
                }`}
              />
              <div
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isFirst ? "bg-text-primary" : "bg-text-muted/70"
                }`}
              />
              <div
                className={`w-px flex-1 ${
                  isLast ? "bg-transparent" : "bg-outline-variant/60"
                }`}
              />
            </div>
            <div className="flex-1 min-w-0 py-1.5 flex flex-col justify-center">
              <span className="text-xs font-medium text-text-primary leading-snug">
                {headlinePrefix}
                {winnerName || t("matchDetail.point")}
                {statTag ? ` (${statTag})` : ""}
              </span>
              {subLabel && (
                <span className="text-[11px] text-text-muted leading-tight mt-0.5">
                  {subLabel}
                </span>
              )}
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
};



const CountdownTimer = ({ scheduledAt }: { scheduledAt?: string }) => {
  const { t } = useTranslation();
  const [timeLeft, setTimeLeft] = useState<string>("00:00:00");
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!scheduledAt) {
      setTimeLeft("STARTING");
      setIsReady(true);
      return;
    }
    
    const target = new Date(scheduledAt).getTime();
    if (isNaN(target)) {
      setTimeLeft("STARTING");
      setIsReady(true);
      return;
    }

    const update = () => {
      const now = new Date().getTime();
      const diff = target - now;

      if (diff <= 0) {
        setTimeLeft("00:00:00");
        setIsReady(true);
        return;
      }

      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft(
        `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
      );
      setIsReady(true);
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [scheduledAt]);

  return (
    <div className="flex flex-col items-center">
      <div className="text-xs font-medium text-text-muted mb-2">vs</div>
      <div className="bg-surface-container w-28 sm:w-48 py-2.5 sm:py-3 rounded-xl border border-outline-variant flex flex-col items-center">
        <div className="text-[11px] font-medium text-text-muted mb-0.5">
          {timeLeft === "STARTING" ? t("match.soon") : t("match.startsIn")}
        </div>
        <div className="font-mono tabular-nums text-lg sm:text-2xl font-semibold text-text-primary">
          {timeLeft}
        </div>
      </div>
    </div>
  );
};

const renderLivePoint = (match: any, idx: number) => {
  if (isRacketGameSport(match.sport_type) && match.scores?.tennis) {
    const p = match.scores.tennis.points?.[idx] ?? 0;
    const opp = match.scores.tennis.points?.[idx === 0 ? 1 : 0] ?? 0;
    const isTiebreak = Boolean(
      match.scores?.is_tiebreak ??
        match.scores?.tennis?.in_tiebreak ??
        match.scores?.tennis?.is_tiebreak
    );
    if (isTiebreak) return String(p);
    const TENNIS_POINTS = ["0", "15", "30", "40", "AD"];
    if (p >= 3 && opp >= 3) return p > opp ? "AD" : "40";
    return TENNIS_POINTS[p] || "0";
  }
  return match.scores?.current?.[idx === 0 ? "home" : "away"] ?? 0;
};

function resolveMatchRules(mData: any) {
  const isBasketball = mData.sport_type === "Basketball";
  const isFootball = isGoalBasedSport(mData.sport_type);
  const isTennis = mData.sport_type === "Tennis";
  const isPadel = mData.sport_type === "Padel";

  let baseDefaults: Record<string, any>;
  if (isBasketball) {
    baseDefaults = {
      quarter_minutes: 10,
      quarters_count: 4,
      shot_clock_seconds: 24,
      overtime_minutes: 5,
      fouls_bonus: 5,
    };
  } else if (isFootball) {
    baseDefaults = {
      half_minutes: mData.sport_type === "Futsal" ? 20 : 45,
      extra_time_minutes: 15,
      tie_breaker: "none",
      max_substitutions: getDefaultMaxSubstitutions(mData.sport_type),
    };
  } else if (isTennis || isPadel) {
    baseDefaults = {
      max_sets: 3,
      set_type: "tiebreak",
      match_format: "best_of_3",
      points_per_set: 6,
      no_ad: isPadel,
    };
  } else {
    baseDefaults = {
      point_cap: null,
      ...getDefaultTournamentRules(mData.sport_type),
      ...(mData.sport_type === "Volleyball" ? { max_substitutions: 6 } : {}),
    };
  }

  if (mData.tournament_id) {
    const tournamentSettings = mData.tournaments?.settings || {};
    const roundOverrides = tournamentSettings.overrides?.[mData.round_number] || {};
    const tournamentDefault = tournamentSettings.default || {};

    return {
      ...baseDefaults,
      ...tournamentDefault,
      ...roundOverrides,
    };
  }

  return {
    ...baseDefaults,
    ...(mData.settings || {}),
  };
}

export default function MatchDetailClient({
  initialMatch = null,
  initialEvents = [],
}: {
  initialMatch?: any;
  initialEvents?: any[];
} = {}) {
  const { t, locale } = useTranslation();
  const { matchId } = useParams();
  const matchIdStr = (Array.isArray(matchId) ? matchId[0] : matchId) || "";
  const router = useRouter();
  const { user: authUser, supabase: authSupabase } = useAuth();
  const activeSupabase = authSupabase || supabase;
  const [match, setMatch] = useState<any>(initialMatch);
  const [rules, setRules] = useState<any>(() =>
    initialMatch ? resolveMatchRules(initialMatch) : null
  );
  const [user, setUser] = useState<any>(null);
  const currentUser = authUser || user;
  const [loading, setLoading] = useState(!initialMatch);
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [expandedSets, setExpandedSets] = useState<Record<number, boolean>>({ 1: true });
  const [matchEvents, setMatchEvents] = useState<any[]>(initialEvents);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activeDetailTab, setActiveDetailTab] = useState<"progress" | "stats" | "lineups" | "spirit" | "rules" | "official">("progress");
  const [prevPath, setPrevPath] = useState<string | null>(null);
  const [footballClockSeconds, setFootballClockSeconds] = useState<number>(() =>
    typeof initialMatch?.scores?.football?.elapsed_seconds === "number"
      ? initialMatch.scores.football.elapsed_seconds
      : 0
  );

  useEffect(() => {
    if (!isGoalBasedSport(match?.sport_type)) return;
    const fb = match?.scores?.football;
    const effectivePeriod = match?.status === "completed" ? "Fim do Jogo" : fb?.period;
    const wentToExtraTime = Boolean(fb?.went_to_extra_time || fb?.period === "Prolongamento");
    const extraTimeMinutes = wentToExtraTime
      ? (rules?.extra_time_minutes ?? match?.settings?.extra_time_minutes ?? 15)
      : 0;
    const cap = getFootballHalfCapSeconds(
      effectivePeriod,
      rules?.half_minutes ?? match?.settings?.half_minutes ?? (match?.sport_type === "Futsal" ? 20 : 45),
      fb?.stoppage_minutes ?? 0,
      extraTimeMinutes
    );
    const current = computeFootballElapsedSeconds(fb, Date.now(), cap);
    setFootballClockSeconds(current);
    if (match?.status === "completed" || !fb?.is_clock_running || typeof fb?.clock_started_at !== "number") return;
    if (cap !== null && current >= cap) return;
    const interval = setInterval(() => {
      const next = computeFootballElapsedSeconds(fb, Date.now(), cap);
      setFootballClockSeconds(next);
      if (cap !== null && next >= cap) {
        clearInterval(interval);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [
    match?.sport_type,
    match?.status,
    match?.settings?.half_minutes,
    rules?.half_minutes,
    match?.settings?.extra_time_minutes,
    rules?.extra_time_minutes,
    match?.scores?.football?.elapsed_seconds,
    match?.scores?.football?.is_clock_running,
    match?.scores?.football?.clock_started_at,
    match?.scores?.football?.period,
    match?.scores?.football?.stoppage_minutes,
    match?.scores?.football?.went_to_extra_time,
  ]);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("sb:prevPath");
      if (stored && !stored.startsWith(`/match/${matchIdStr}`)) {
        setPrevPath(stored);
      }
    } catch {
      // ignore storage errors
    }
  }, [matchIdStr]);
  const [isChangingUmpire, setIsChangingUmpire] = useState(false);
  const [isStreamModalOpen, setIsStreamModalOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const { isBlocked, blockUser, unblockUser } = useBlockedUsers();
  const [isRosterModalOpen, setIsRosterModalOpen] = useState(false);
  const [editingGoalEvent, setEditingGoalEvent] = useState<EditableGoalEvent | null>(null);
  const [isWalkoverModalOpen, setIsWalkoverModalOpen] = useState(false);
  const [walkoverWinnerIdx, setWalkoverWinnerIdx] = useState<0 | 1>(0);
  const [submittingWalkover, setSubmittingWalkover] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [subscriptionTier, setSubscriptionTier] = useState<string>("free");
  const menuRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);

  const isOrganizer = Boolean(
    currentUser && (
      currentUser.id === match?.organizer_id ||
      currentUser.id === match?.tournaments?.organizer_id
    )
  );
  const isUmpire = Boolean(currentUser && match?.umpire_id === currentUser.id);
  const canManageOfficial = Boolean(isOrganizer || isUmpire);
  const canStart = Boolean(isOrganizer || isUmpire);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isMenuOpen]);

  const toggleSetExpanded = (setNumber: number) => {
    setExpandedSets((prev) => ({
      ...prev,
      [setNumber]: !prev[setNumber],
    }));
  };

  const handleOpenStreamOverlay = () => {
    if (canManageOfficial || subscriptionTier === "pro") {
      setIsStreamModalOpen(true);
    } else {
      setIsUpgradeModalOpen(true);
    }
  };

  // Search state
  const [userSearch, setUserSearch] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Dynamically update browser tab title with abbreviated names
  useEffect(() => {
    if (match?.participants) {
      const p1 = formatTeamOrPlayerName(match.participants[0]?.name) || "TBD";
      const p2 = formatTeamOrPlayerName(match.participants[1]?.name) || "TBD";
      const resolvedEventName = getMatchEventName(match);
      const tournamentName = resolvedEventName ? ` | ${resolvedEventName}` : " | ScoreBoard";
      document.title = `${p1} vs ${p2}${tournamentName}`;
    }
  }, [match?.participants, match?.tournaments?.name, match?.settings?.event_name]);

  useEffect(() => {
    if (!currentUser?.id) {
      setSubscriptionTier("free");
      return;
    }

    let cancelled = false;
    supabase
      .from("users")
      .select("subscription_tier")
      .eq("id", currentUser.id)
      .maybeSingle()
      .then(({ data }: { data: { subscription_tier?: string } | null }) => {
        if (!cancelled && data?.subscription_tier) {
          setSubscriptionTier(data.subscription_tier);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);

  useEffect(() => {
    let cancelled = false;

    const fetchAll = async () => {
      try {
        const [matchRes, eventsRes] = await Promise.all([
          supabase
            .from("matches")
            .select("*, tournaments(*)")
            .eq("id", matchIdStr)
            .single(),
          supabase
            .from("match_events")
            .select("*")
            .eq("match_id", matchIdStr)
            .order("created_at", { ascending: true }),
        ]);

        if (cancelled) return;

        const { data: mData, error: mError } = matchRes;

        if (mError) {
          console.error("Supabase Error fetching match:", mError);
          toast.error(`Error fetching match: ${mError.message}`);
          setLoading(false);
          return;
        }

        if (eventsRes.data) {
          setMatchEvents(eventsRes.data);
        }

        if (mData) {
          const ownerId = mData.organizer_id || mData.tournaments?.organizer_id;
          const needOrganizerFetch = Boolean(ownerId && ownerId !== mData.umpire_id);

          const [umpireRes, organizerRes] = await Promise.all([
            mData.umpire_id
              ? supabase
                  .from("users")
                  .select(currentUser ? "id, username, display_name, subscription_tier" : "id, username")
                  .eq("id", mData.umpire_id)
                  .single()
              : Promise.resolve({ data: null }),
            needOrganizerFetch
              ? supabase
                  .from("users")
                  .select(currentUser ? "id, username, subscription_tier" : "id, username")
                  .eq("id", ownerId)
                  .single()
              : Promise.resolve({ data: null }),
          ]);

          if (cancelled) return;

          const umpireData = umpireRes.data ?? null;
          const organizerData =
            ownerId && ownerId === mData.umpire_id ? umpireData : (organizerRes.data ?? null);

          const matchWithUmpire = { ...mData, umpire: umpireData, organizer: organizerData };
          setMatch(matchWithUmpire);
          setRules(resolveMatchRules(mData));
        }
        setLoading(false);
      } catch (err: any) {
        if (cancelled) return;
        console.error("Supabase Error fetching match:", err);
        setLoading(false);
      }
    };

    fetchAll();

    const handleRefreshOnReturn = () => {
      if (document.visibilityState === "visible") {
        void fetchAll();
      }
    };
    const handlePageShow = () => {
      void fetchAll();
    };
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("focus", handlePageShow);
    document.addEventListener("visibilitychange", handleRefreshOnReturn);

    // Set up real-time subscription (High-concurrency broadcast + table changes fallback)
    let channel: any = null;
    try {
      channel = supabase
        .channel(`match:${matchIdStr}`)
        .on(
          'broadcast',
          { event: 'score_update' },
          (response: any) => {
            const payload = response?.payload;
            // Guard against unverified client broadcast spoofing
            if (payload && payload.match_id === matchIdStr && typeof payload.scores === 'object') {
              setMatch((prev: any) => {
                if (prev?.status === 'completed') return prev;
                return {
                  ...prev,
                  scores: payload.scores ?? prev?.scores,
                  status: payload.status !== 'completed' ? (payload.status ?? prev?.status) : prev?.status,
                };
              });
              if (payload.event_data && typeof payload.event_data === 'object') {
                setMatchEvents((prev) => [
                  ...prev,
                  {
                    match_id: payload.match_id,
                    event_data: payload.event_data,
                    created_at: new Date().toISOString(),
                  },
                ]);
              }
            }
          }
        );

      channel.subscribe();
    } catch (err) {
      console.warn('[MatchDetail] Realtime unavailable:', err);
    }

    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("focus", handlePageShow);
      document.removeEventListener("visibilitychange", handleRefreshOnReturn);
      if (channel) {
        try { supabase.removeChannel(channel); } catch {}
      }
    };
  }, [matchIdStr]);

  useEffect(() => {
    const searchUsers = async () => {
      if (userSearch.trim().length < 2) {
        setSearchResults([]);
        return;
      }

      setIsSearching(true);
      const { data, error } = await supabase.rpc("search_umpires", {
        p_query: userSearch.trim()
      });

      if (!error && data) {
        setSearchResults(data);
      }
      setIsSearching(false);
    };

    const debounceTimer = setTimeout(searchUsers, 300);
    return () => clearTimeout(debounceTimer);
  }, [userSearch]);

  const warnScheduleConflicts = async (updatedMatch: {
    id: string;
    status?: string | null;
    court?: string | null;
    scheduled_at?: string | null;
    umpire_id?: string | null;
    tournament_id?: string | null;
  }) => {
    if (!updatedMatch.tournament_id || !updatedMatch.scheduled_at) return;
    const { data: siblings } = await activeSupabase
      .from("matches")
      .select("id, status, court, scheduled_at, umpire_id, participants")
      .eq("tournament_id", updatedMatch.tournament_id);

    if (!siblings) return;
    const conflicts = findMatchScheduleConflicts(updatedMatch, siblings);
    for (const c of conflicts) {
      const msg =
        c.type === "court"
          ? t("matchDetail.courtOverlapWarning", {
              court: c.court || "This court",
              match: c.otherMatchLabel,
            })
          : t("matchDetail.refereeOverlapWarning", {
              match: c.otherMatchLabel,
            });
      toast.warning(msg);
    }
  };

  const appointUmpire = async (selectedUser: any | null) => {
    const newUmpireId = selectedUser ? selectedUser.id : null;
    try {
      const { error } = await activeSupabase.rpc("appoint_match_umpire", {
        p_match_id: matchIdStr,
        p_new_umpire_id: newUmpireId,
      });

      if (error) {
        toast.error("Failed to update referee: " + error.message);
      } else {
        setMatch((prev: any) => ({
          ...prev,
          umpire_id: newUmpireId,
          umpire: selectedUser,
          umpire_invite_status: newUmpireId && newUmpireId === currentUser?.id ? "accepted" : "pending",
        }));
        setIsChangingUmpire(false);
        setUserSearch("");
        setSearchResults([]);
        if (selectedUser) {
          const name = selectedUser.username || selectedUser.display_name || "Official";
          toast.success(`${name} ${t("matchDetail.refereeAppointed")}`);
          void warnScheduleConflicts({
            id: matchIdStr,
            status: match?.status,
            court: match?.court,
            scheduled_at: match?.scheduled_at,
            umpire_id: newUmpireId,
            tournament_id: match?.tournament_id,
          });
        } else {
          toast.success(t("match.umpireUnassigned"));
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to update referee");
    }
  };
  const handleSaveRules = async (
    rulesOrSets: Record<string, any> | number,
    pointsOrCourt?: any,
    cap?: number | null,
    court?: string | null,
    noAd?: boolean,
    eventName?: string | null,
    location?: { city: string | null; country: string | null }
  ) => {
    let newRules: Record<string, any>;
    let targetCourt: string | null = null;

    if (typeof rulesOrSets === "object") {
      newRules = { ...rules, ...rulesOrSets };
      targetCourt = pointsOrCourt !== undefined ? pointsOrCourt : match.court;
    } else {
      newRules = { 
        ...rules, 
        max_sets: rulesOrSets, 
        points_per_set: pointsOrCourt, 
        point_cap: cap,
        ...(noAd !== undefined ? { no_ad: noAd } : {}),
        ...(eventName !== undefined ? { event_name: eventName } : {})
      };
      targetCourt = court !== undefined ? court : match.court;
    }

    const { error } = await supabase
      .from("matches")
      .update({ 
        settings: newRules,
        court: targetCourt,
        ...(location
          ? {
              location_city: location.city,
              location_country: location.country,
            }
          : {}),
      })
      .eq("id", matchIdStr);

    if (!error) {
      setRules(newRules);
      setMatch({ ...match, settings: newRules, court: targetCourt });
      toast.success("Match rules updated!");
      setIsRuleModalOpen(false);
      void warnScheduleConflicts({
        id: matchIdStr,
        status: match?.status,
        court: targetCourt,
        scheduled_at: match?.scheduled_at,
        umpire_id: match?.umpire_id,
        tournament_id: match?.tournament_id,
      });
    } else {
      toast.error("Error updating rules: " + error.message);
    }
  };

  const handleShare = async () => {
    const p1 = formatTeamOrPlayerName(match?.participants?.[0]?.name) || "TBD";
    const p2 = formatTeamOrPlayerName(match?.participants?.[1]?.name) || "TBD";
    const shareData = {
      title: `${p1} vs ${p2}`,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.href);
        toast.success("Link copied to clipboard!");
      }
    } catch (err) {
      console.error("Error sharing:", err);
    }
  };

  const handleDeleteMatch = async () => {
    const { error } = await supabase.from("matches").delete().eq("id", matchIdStr);
    if (error) {
      toast.error("Failed to delete match: " + error.message);
    } else {
      toast.success("Match deleted successfully!");
      if (match?.tournament_id) {
        router.push(`/tournament/${match.tournament_id}`);
      } else {
        router.push("/my-matches");
      }
    }
  };

  if (loading) return (
    <div className="min-h-screen bg-surface text-on-surface-variant flex items-center justify-center font-label text-xs font-bold uppercase tracking-[0.2em]">
      Loading Match Details
    </div>
  );
  if (!match) return (
    <div className="min-h-screen bg-surface text-on-surface-variant flex items-center justify-center font-label text-xs font-bold uppercase tracking-[0.2em]">
      Match Not Found
    </div>
  );

  const isWalkover = Boolean(match.scores?.walkover);
  const walkoverWinner = match.scores?.winner_index;
  const isPointsBased =
    isGoalBasedSport(match.sport_type) ||
    match.sport_type === "Basketball" ||
    match.settings?.scoring_mode === "americano";
  const setsData = extractSetsData(match.scores);
  const sets = [
    isWalkover
      ? walkoverWinner === 0
        ? "W.O."
        : "–"
      : isPointsBased
      ? (match.scores?.current?.home ?? 0)
      : countSetsWon(setsData, 0),
    isWalkover
      ? walkoverWinner === 1
        ? "W.O."
        : "–"
      : isPointsBased
      ? (match.scores?.current?.away ?? 0)
      : countSetsWon(setsData, 1),
  ];
  const isCompleted = match.status === 'completed';

  const handleAwardWalkover = async () => {
    setSubmittingWalkover(true);
    try {
      const { error } = await supabase.functions.invoke("finalize-match", {
        body: {
          matchId: matchIdStr,
          walkover: true,
          winnerIndex: walkoverWinnerIdx,
        },
      });
      if (error) {
        let msg = error.message;
        try {
          const body = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
          if (body?.error) msg = body.error;
        } catch {
          // keep default
        }
        toast.error(msg);
        return;
      }
      toast.success(t("matchDetail.walkoverAwarded"));
      setIsWalkoverModalOpen(false);
      window.location.reload();
    } catch (err: any) {
      toast.error(err?.message || "Failed to award walkover");
    } finally {
      setSubmittingWalkover(false);
    }
  };

  // Determine back destination and label
  const backTab = match.group_label ? 'group_matches' : 'bracket';
  const fallbackHref = match.tournament_id ? `/tournament/${match.tournament_id}?tab=${backTab}` : "/";
  const backHref = prevPath || fallbackHref;

  const getBackLabel = (path: string | null): string => {
    if (!path) return match.tournament_id ? "Back to Tournament" : "Back to Matches";
    if (path.startsWith("/my-matches")) return "Back to My Matches";
    if (path.startsWith("/notifications")) return "Back to Notifications";
    if (path.startsWith("/tournament/")) return "Back to Tournament";
    if (path.startsWith("/user/")) return "Back to Profile";
    if (path.includes("tab=following")) return "Back to Favorites";
    if (path.includes("tab=tournaments")) return "Back to Tournaments";
    return "Back to Matches";
  };

  return (
    <div className="min-h-screen bg-transparent text-on-surface px-4 sm:px-6 py-3 sm:py-6 flex flex-col items-center relative">
      {/* MATCH ATMOSPHERE BACKGROUND */}
      <MatchAtmosphereBackground sportType={match.sport_type} mode="spectator" />

      <div className="w-full max-w-4xl relative z-10">
        {/* HERO / BIG MATCH CARD */}
        <div
          ref={heroRef}
          className="relative bg-surface-container rounded-2xl p-4 sm:p-6 border border-outline-variant shadow-xl overflow-hidden mb-6"
        >
          {/* Top Bar: Back + Author Chip, Tournament Pill, Actions (Sport+Favorite, Options Menu) */}
          <div className="relative z-20 grid grid-cols-2 md:grid-cols-[1fr_auto_1fr] items-center gap-x-3 gap-y-2.5 mb-4 sm:mb-6">
            {/* Left: Back Button & Owner Pill */}
            <div className="col-start-1 row-start-1 flex items-center gap-2 min-w-0">
              <Link
                href={backHref}
                aria-label={getBackLabel(prevPath)}
                title={getBackLabel(prevPath)}
                className="w-8 h-8 rounded-lg bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-text-secondary hover:text-text-primary inline-flex items-center justify-center transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              </Link>
              {(match.organizer?.username || match.organizer?.email) && (
                <Link
                  href={`/user/${encodeURIComponent(match.organizer.username || match.organizer.email.split("@")[0])}`}
                  className="h-7 px-2.5 rounded-md bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-text-secondary hover:text-text-primary transition-colors inline-flex items-center text-xs font-medium cursor-pointer truncate"
                  title={`@${match.organizer.username || match.organizer.email.split("@")[0]}`}
                >
                  <span className="truncate leading-none">
                    @{match.organizer.username || match.organizer.email.split("@")[0]}
                  </span>
                </Link>
              )}
            </div>

            {/* Top-Right: Compound Sport + Favorite Button & 3-Dots Dropdown Menu */}
            <div className="col-start-2 md:col-start-3 row-start-1 justify-self-end flex items-center gap-2 shrink-0">
              <SportFavoriteButton
                entityId={matchIdStr}
                entityType="match"
                organizerId={match.organizer_id}
                sport={match.sport_type}
                size="sm"
              />

              <div className="relative shrink-0" ref={menuRef}>
                <button
                  onClick={() => setIsMenuOpen((prev) => !prev)}
                  title={t("match.options")}
                  className="w-8 h-8 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary border border-outline-variant transition-colors flex items-center justify-center cursor-pointer"
                  aria-haspopup="true"
                  aria-expanded={isMenuOpen}
                >
                  <span className="material-symbols-outlined text-[18px]">more_vert</span>
                </button>

              {isMenuOpen && (
                <div className="absolute right-0 top-10 w-48 py-1 bg-surface-container-high rounded-xl border border-outline-variant shadow-xl z-50 overflow-hidden">
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      setIsQrModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-container flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px] text-text-muted">share</span>
                    {t("match.shareLink")}
                  </button>

                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      handleOpenStreamOverlay();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-container flex items-center gap-2 transition-colors cursor-pointer border-t border-outline-variant"
                  >
                    <span className="material-symbols-outlined text-[16px] text-text-muted">podcasts</span>
                    <span className="flex-1">{t("match.streamOverlay")}</span>
                    {subscriptionTier !== "pro" && !canManageOfficial && (
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded-md bg-surface-container font-medium text-text-secondary border border-outline-variant">
                        PRO
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      setIsReportModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-container flex items-center gap-2 transition-colors cursor-pointer border-t border-outline-variant"
                  >
                    <span className="material-symbols-outlined text-[16px] text-text-muted">flag</span>
                    {t("matchDetail.report")}
                  </button>

                  {currentUser?.id && match?.organizer_id && match.organizer_id !== currentUser.id && (
                    <button
                      onClick={async () => {
                        const targetId = match.organizer_id as string;
                        const alreadyBlocked = isBlocked(targetId);
                        setIsMenuOpen(false);
                        if (alreadyBlocked) {
                          if (!window.confirm("Unblock this user? You will see their matches and tournaments again.")) return;
                          const { error } = await unblockUser(targetId);
                          if (error) toast.error("Could not unblock user.");
                          else toast.success("User unblocked.");
                        } else {
                          if (!window.confirm("Block this user? You won't see matches or tournaments created by them.")) return;
                          const { error } = await blockUser(targetId);
                          if (error) toast.error("Could not block user.");
                          else {
                            toast.success("User blocked.");
                            router.push("/");
                          }
                        }
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-surface-container flex items-center gap-2 transition-colors cursor-pointer border-t border-outline-variant ${
                        isBlocked(match.organizer_id) ? "text-text-secondary" : "text-rose-400"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">block</span>
                      {isBlocked(match.organizer_id) ? "Unblock user" : "Block user"}
                    </button>
                  )}

                  {canManageOfficial && isTeamRosterSport(match?.sport_type) && (
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        setIsRosterModalOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-container flex items-center gap-2 transition-colors cursor-pointer border-t border-outline-variant"
                    >
                      <span className="material-symbols-outlined text-[16px] text-text-muted">groups</span>
                      {t("matchDetail.teamRosters")}
                    </button>
                  )}

                  {canManageOfficial && !isCompleted && match.status !== "cancelled" && (
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        setIsWalkoverModalOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-container flex items-center gap-2 transition-colors cursor-pointer border-t border-outline-variant"
                    >
                      <span className="material-symbols-outlined text-[16px] text-text-muted">gavel</span>
                      {t("matchDetail.walkoverTitle")}
                    </button>
                  )}

                  {isOrganizer && (
                    match.tournament_id ? (
                      <button
                        disabled
                        title={t("match.lockedTournamentMatch")}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-text-muted/40 cursor-not-allowed flex items-center gap-2 border-t border-outline-variant select-none"
                      >
                        <span className="material-symbols-outlined text-[16px] opacity-40">delete</span>
                        <span className="flex-1 opacity-50">{t("common.delete")}</span>
                        <span className="material-symbols-outlined text-[14px] text-text-muted/40" title={t("match.lockedTournamentMatch")}>lock</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          setIsDeleteModalOpen(true);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 transition-colors cursor-pointer border-t border-outline-variant"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                        {t("match.deleteMatch")}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
            </div>

            {(() => {
              const eventName = getMatchEventName(match);
              if (!eventName) return null;
              return (
                <div className="col-span-2 md:col-span-1 md:col-start-2 md:row-start-1 min-w-0 flex justify-center">
                  {match.tournament_id ? (
                    <Link
                      href={`/tournament/${match.tournament_id}`}
                      className="inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-text-secondary hover:text-text-primary transition-colors max-w-full sm:max-w-md"
                      title={eventName}
                    >
                      <span className="text-xs font-medium truncate">
                        {eventName}
                      </span>
                    </Link>
                  ) : (
                    <div
                      className="inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-container-high border border-outline-variant text-text-secondary max-w-full sm:max-w-md"
                      title={eventName}
                    >
                      <span className="text-xs font-medium truncate">
                        {eventName}
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="relative flex flex-col items-center">
            <div className="w-full max-w-xl sm:max-w-2xl grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 sm:gap-6 md:gap-8 items-start mb-4">
              {/* Left Team Box */}
              <div className="flex flex-col items-center gap-2.5 sm:gap-4 min-w-0 w-full">
                <div className="w-20 h-20 sm:w-28 sm:h-28 md:w-36 md:h-36 rounded-2xl sm:rounded-3xl bg-surface-container border border-outline-variant flex items-center justify-center">
                  {match.status === "scheduled" ? (
                    <span className="font-sans font-medium text-lg sm:text-2xl md:text-3xl text-text-secondary">
                      {getInitials(match.participants?.[0]?.name)}
                    </span>
                  ) : (
                    <span className="font-digital text-5xl sm:text-7xl md:text-8xl text-text-primary select-none">
                      {sets[0]}
                    </span>
                  )}
                </div>
                <h2
                  title={match.participants?.[0]?.name || undefined}
                  className="font-sans font-medium text-xs sm:text-lg md:text-xl text-center text-text-primary w-full max-w-[140px] sm:max-w-[220px] md:max-w-[280px] leading-tight line-clamp-2 [overflow-wrap:anywhere]"
                >
                  {formatTeamOrPlayerName(match.participants?.[0]?.name) || "TBD"}
                </h2>
              </div>

              {/* Center - Countdown or VS + Status & Date */}
              <div className="flex flex-col items-center justify-center self-center gap-1.5 min-w-[60px] sm:min-w-[100px] md:min-w-[120px] text-center">
                {match.status !== "ongoing" && match.status !== "completed" ? (
                  <>
                    <CountdownTimer scheduledAt={match.scheduled_at} />
                    <span className="text-[11px] font-medium text-text-muted">
                      {getStatusTranslation(match.status, t)}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-medium text-text-muted">vs</div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                      {match.status === "ongoing" && (
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                      )}
                      <span className={match.status === "ongoing" ? "text-text-primary" : "text-text-muted"}>
                        {match.scores?.completion_reason === "expired"
                          ? t("matchDetail.expired")
                          : getStatusTranslation(match.status, t)}
                      </span>
                    </div>
                    {isGoalBasedSport(match.sport_type) && match.scores?.football && (
                      <>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-surface-container-high border border-outline-variant text-text-primary tabular-nums">
                          {!isCompleted && match.scores.football.period && (
                            <span className="font-sans text-[11px] font-medium text-text-secondary">
                              {match.scores.football.period} ·
                            </span>
                          )}
                          <span className="font-digital text-sm">
                            {formatFootballClock(footballClockSeconds)}
                          </span>
                          {(match.scores.football.stoppage_minutes ?? 0) > 0 && (
                            <span className="text-xs font-mono text-amber-400">
                              +{match.scores.football.stoppage_minutes}&apos;
                            </span>
                          )}
                        </div>
                        {match.scores.football.penalties &&
                          (match.scores.football.penalties.home > 0 ||
                            match.scores.football.penalties.away > 0) && (
                            <span className="text-[11px] font-medium text-text-secondary tabular-nums">
                              {t("matchDetail.penaltiesLabel")}{" "}
                              {match.scores.football.penalties.home} - {match.scores.football.penalties.away}
                            </span>
                          )}
                      </>
                    )}
                  </>
                )}
                {(match.scheduled_at || match.created_at) && (
                  <span className="text-[11px] font-mono tabular-nums text-text-muted whitespace-nowrap">
                    {new Date(match.scheduled_at || match.created_at).toLocaleDateString(
                      locale === "en" ? "en-GB" : locale,
                      {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "UTC",
                      }
                    )}
                  </span>
                )}
                {(() => {
                  const locationText = [
                    match.location_city || match.tournaments?.location_city || "",
                    match.location_country || match.tournaments?.location_country || "",
                  ]
                    .filter(Boolean)
                    .join(", ");
                  if (!locationText) return null;
                  return (
                    <div
                      className="text-[11px] leading-snug text-text-muted text-center max-w-[150px] sm:max-w-[220px] line-clamp-3 [overflow-wrap:anywhere]"
                      title={locationText}
                    >
                      {locationText}
                    </div>
                  );
                })()}
              </div>

              {/* Right Team Box */}
              <div className="flex flex-col items-center gap-2.5 sm:gap-4 min-w-0 w-full">
                <div className="w-20 h-20 sm:w-28 sm:h-28 md:w-36 md:h-36 rounded-2xl sm:rounded-3xl bg-surface-container border border-outline-variant flex items-center justify-center">
                  {match.status === "scheduled" ? (
                    <span className="font-sans font-medium text-lg sm:text-2xl md:text-3xl text-text-secondary">
                      {getInitials(match.participants?.[1]?.name)}
                    </span>
                  ) : (
                    <span className="font-digital text-5xl sm:text-7xl md:text-8xl text-text-primary select-none">
                      {sets[1]}
                    </span>
                  )}
                </div>
                <h2
                  title={match.participants?.[1]?.name || undefined}
                  className="font-sans font-medium text-xs sm:text-lg md:text-xl text-center text-text-primary w-full max-w-[140px] sm:max-w-[220px] md:max-w-[280px] leading-tight line-clamp-2 [overflow-wrap:anywhere]"
                >
                  {formatTeamOrPlayerName(match.participants?.[1]?.name) || "TBD"}
                </h2>
              </div>
            </div>

            {/* SCOREBOARD TABLE (QUARTERS FOR BASKETBALL, SETS FOR VOLLEYBALL/TENNIS) */}
            {match.sport_type === "Basketball" ? (
              <div className="w-full mt-8 pt-6 border-t border-outline-variant">
                <div className="bg-surface-container-high/30 rounded-xl border border-outline-variant overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-container-high/60 border-b border-outline-variant text-[11px] font-medium text-text-muted">
                      <tr>
                        <th className="py-2.5 px-4 text-left font-normal">{t("common.team")}</th>
                        <th className="py-2.5 px-3 text-center min-w-[44px] font-normal">Q1</th>
                        <th className="py-2.5 px-3 text-center min-w-[44px] font-normal">Q2</th>
                        <th className="py-2.5 px-3 text-center min-w-[44px] font-normal">Q3</th>
                        <th className="py-2.5 px-3 text-center min-w-[44px] font-normal">Q4</th>
                        {(match.scores?.basketball?.quarters?.length || 0) > 4 && (
                          <th className="py-2.5 px-3 text-center min-w-[44px] font-normal">OT</th>
                        )}
                        <th className="py-2.5 px-4 text-center font-semibold text-text-primary min-w-[50px] bg-surface-container-high/40">
                          {t("common.total")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {[0, 1].map((pIdx) => {
                        const playerName = formatTeamOrPlayerName(match.participants?.[pIdx]?.name) || t("common.teamDefault", { num: pIdx + 1 });
                        const bQuarters = match.scores?.basketball?.quarters || [];
                        const totalScore = match.scores?.current?.[pIdx === 0 ? "home" : "away"] ?? 0;
                        const oppTotal = match.scores?.current?.[pIdx === 0 ? "away" : "home"] ?? 0;
                        const isMatchWinner = isCompleted && totalScore > oppTotal;

                        return (
                          <tr key={pIdx} className={isMatchWinner ? "bg-surface-container-high/20" : ""}>
                            <td className="py-3 px-4 font-medium text-text-primary flex items-center gap-2">
                              <span className={isMatchWinner ? "font-semibold text-text-primary" : "text-text-secondary"}>
                                {playerName}
                              </span>
                              {isMatchWinner && (
                                <span className="material-symbols-outlined text-text-primary text-[15px]" title="Winner">
                                  emoji_events
                                </span>
                              )}
                            </td>
                            {[0, 1, 2, 3].map((qIdx) => (
                              <td key={qIdx} className="py-3 px-3 text-center font-digital text-base text-text-secondary">
                                {bQuarters[qIdx]?.[pIdx === 0 ? "home" : "away"] ?? 0}
                              </td>
                            ))}
                            {bQuarters.length > 4 && (
                              <td key={4} className="py-3 px-3 text-center font-digital text-base text-text-secondary">
                                {bQuarters[4]?.[pIdx === 0 ? "home" : "away"] ?? 0}
                              </td>
                            )}
                            <td className="py-3 px-4 text-center font-digital font-semibold text-lg text-text-primary bg-surface-container-high/40">
                              {totalScore}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : isGoalBasedSport(match.sport_type) ? (
              <div className="w-full mt-8 pt-6 border-t border-outline-variant">
                <div className="bg-surface-container-high/30 rounded-xl border border-outline-variant overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-container-high/60 border-b border-outline-variant text-[11px] font-medium text-text-muted">
                      <tr>
                        <th className="py-2.5 px-4 text-left font-normal">{t("common.team")}</th>
                        {match.sport_type === "Ultimate Frisbee" ? (
                          <>
                            <th className="py-2.5 px-3 text-center font-normal">TO</th>
                            <th className="py-2.5 px-3 text-center font-normal">Turnovers</th>
                          </>
                        ) : (
                          <>
                            <th className="py-2.5 px-3 text-center font-normal">YC</th>
                            <th className="py-2.5 px-3 text-center font-normal">RC</th>
                          </>
                        )}
                        <th className="py-2.5 px-4 text-center font-semibold text-text-primary min-w-[60px] bg-surface-container-high/40">
                          {t("common.total")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {[0, 1].map((pIdx) => {
                        const sideKey = pIdx === 0 ? "home" : "away";
                        const pName = formatTeamOrPlayerName(match.participants?.[pIdx]?.name) || t("common.teamDefault", { num: pIdx + 1 });
                        const goalsCount = match.scores?.current?.[sideKey] ?? 0;
                        const oppGoals = match.scores?.current?.[pIdx === 0 ? "away" : "home"] ?? 0;
                        const isWinner = isCompleted && goalsCount > oppGoals;
                        const fbStats = match.scores?.football || {};
                        const yc = fbStats.yellow_cards?.[sideKey] ?? 0;
                        const rc = fbStats.red_cards?.[sideKey] ?? 0;
                        const toLeft = fbStats.timeouts?.[sideKey] ?? 2;
                        const turnoversCount = fbStats.turnovers?.[sideKey] ?? 0;

                        return (
                          <tr key={pIdx} className={isWinner ? "bg-surface-container-high/20" : ""}>
                            <td className="py-3 px-4 font-medium text-text-primary flex items-center gap-2">
                              <span className={isWinner ? "font-semibold text-text-primary" : "text-text-secondary"}>
                                {pName}
                              </span>
                              {isWinner && (
                                <span className="material-symbols-outlined text-text-primary text-[15px]" title="Winner">
                                  emoji_events
                                </span>
                              )}
                            </td>
                            {match.sport_type === "Ultimate Frisbee" ? (
                              <>
                                <td className="py-3 px-3 text-center font-mono text-xs text-text-secondary">
                                  {toLeft}/2
                                </td>
                                <td className="py-3 px-3 text-center font-mono text-xs text-text-secondary">
                                  {turnoversCount}
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="py-3 px-3 text-center font-mono text-xs text-amber-400">
                                  {yc}
                                </td>
                                <td className="py-3 px-3 text-center font-mono text-xs text-rose-400">
                                  {rc}
                                </td>
                              </>
                            )}
                            <td className="py-3 px-4 text-center font-digital font-semibold text-2xl text-text-primary bg-surface-container-high/40">
                              {goalsCount}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (setsData.length > 0 || match.status === "ongoing") && (
              <div className="w-full mt-8 pt-6 border-t border-outline-variant">
                <div className="bg-surface-container-high/30 rounded-xl border border-outline-variant overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-container-high/60 border-b border-outline-variant text-[11px] font-medium text-text-muted">
                      <tr>
                        <th className="py-2.5 px-4 text-left font-normal">{t("common.team")}</th>
                        {setsData.map((_: any, idx: number) => (
                          <th key={idx} className="py-2.5 px-3 text-center font-normal min-w-[44px]">
                            Set {idx + 1}
                          </th>
                        ))}
                        {match.status === "ongoing" && (
                          (match.sport_type === "Tennis" || match.sport_type === "Padel") ? (
                            <>
                              <th className="py-2.5 px-3 text-center text-text-secondary font-medium min-w-[44px]">
                                {t("common.games")}
                              </th>
                              <th className="py-2.5 px-3 text-center text-text-primary font-medium min-w-[44px] bg-surface-container-high/40">
                                {t("common.pointsLabel")}
                              </th>
                            </>
                          ) : (
                            <th className="py-2.5 px-3 text-center text-text-secondary font-medium min-w-[50px] bg-surface-container-high/40">
                              <span className="inline-flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                Set {setsData.length + 1}
                              </span>
                            </th>
                          )
                        )}
                        <th className="py-2.5 px-4 text-center font-semibold text-text-primary min-w-[50px] bg-surface-container-high/40">
                          Sets
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {[0, 1].map((pIdx) => {
                        const playerName = formatTeamOrPlayerName(match.participants?.[pIdx]?.name) || t("common.teamDefault", { num: pIdx + 1 });
                        const isServing = match.status === "ongoing" && match.scores?.serving_index === pIdx;
                        const isMatchWinner = isCompleted && sets[pIdx] > sets[pIdx === 0 ? 1 : 0];

                        return (
                          <tr key={pIdx} className={isMatchWinner ? "bg-surface-container-high/20" : ""}>
                            <td className="py-3 px-4 font-medium text-text-primary flex items-center gap-2">
                              <span className={isMatchWinner ? "font-semibold text-text-primary" : "text-text-secondary"}>
                                {playerName}
                              </span>
                              {isServing && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-text-primary shrink-0"
                                  title="Serving"
                                />
                              )}
                              {isMatchWinner && (
                                <span className="material-symbols-outlined text-text-primary text-[15px]" title="Winner">
                                  emoji_events
                                </span>
                              )}
                            </td>
                            {setsData.map((s: any, sIdx: number) => {
                              const pScore = pIdx === 0 ? (s.home ?? s.team1 ?? 0) : (s.away ?? s.team2 ?? 0);
                              const oScore = pIdx === 0 ? (s.away ?? s.team2 ?? 0) : (s.home ?? s.team1 ?? 0);
                              const wonSet = pScore > oScore;
                              const tbVal = s.tiebreak
                                ? pIdx === 0
                                  ? s.tiebreak.home
                                  : s.tiebreak.away
                                : null;

                              return (
                                <td
                                  key={sIdx}
                                  className={`py-3 px-3 text-center font-digital text-base ${
                                    wonSet ? "font-semibold text-text-primary" : "text-text-muted"
                                  }`}
                                >
                                  <span>{pScore}</span>
                                  {tbVal !== null && tbVal !== undefined && (
                                    <sup className="text-[10px] font-mono font-medium text-text-muted ml-0.5">{tbVal}</sup>
                                  )}
                                </td>
                              );
                            })}
                            {match.status === "ongoing" && (
                              (match.sport_type === "Tennis" || match.sport_type === "Padel") ? (
                                <>
                                  <td className="py-3 px-3 text-center font-digital text-base text-text-secondary">
                                    {match.scores?.tennis?.games?.[pIdx] ?? 0}
                                  </td>
                                  <td className="py-3 px-3 text-center font-digital font-semibold text-base text-text-primary bg-surface-container-high/40">
                                    {renderLivePoint(match, pIdx)}
                                  </td>
                                </>
                              ) : (
                                <td className="py-3 px-3 text-center font-digital font-semibold text-base text-text-primary bg-surface-container-high/40">
                                  {match.scores?.current?.[pIdx === 0 ? "home" : "away"] ?? 0}
                                </td>
                              )
                            )}
                            <td className="py-3 px-4 text-center font-mono tabular-nums font-semibold text-sm text-text-primary bg-surface-container-high/40">
                              {sets[pIdx]}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {canStart && !isCompleted ? (
          <div className="mt-6">
            <button
              onClick={async () => {
                const { error } = await activeSupabase
                  .from("matches")
                  .update({ status: "ongoing" })
                  .eq("id", matchIdStr);
                if (error) {
                  toast.error("Failed to start match: " + error.message);
                } else {
                  router.push(`/match/${matchIdStr}/scoreboard`);
                }
              }}
              className="w-full py-3.5 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <span className="material-symbols-outlined text-[18px]">play_circle</span>
              {match.status === "scheduled" ? t("match.startScoreboard") : t("match.openScoreboard")}
            </button>
          </div>
        ) : (
          <div className="mt-6">
            {isCompleted ? (
              <div className="w-full py-3 rounded-xl bg-surface-container border border-outline-variant text-text-muted text-center text-xs font-medium">
                {t("match.matchCompleted")}
              </div>
            ) : (
              <div className="w-full py-3 rounded-xl bg-surface-container border border-outline-variant text-text-muted text-center text-xs font-medium px-4">
                {t("match.waitingUmpireStart")}
              </div>
            )}
          </div>
        )}

        {/* DETAIL TABS (Score Progress, Match Rules, Match Official) */}
        <div className="mt-4 mb-3">
          <div className="w-full flex p-1 rounded-xl bg-surface-container border border-outline-variant gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveDetailTab("progress")}
              className={`flex-1 justify-center px-2 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors flex items-center gap-1 sm:gap-1.5 cursor-pointer shrink-0 ${
                activeDetailTab === "progress"
                  ? "bg-surface-container-high text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-secondary"
              }`}
            >
              <span className="material-symbols-outlined text-[14px] sm:text-[15px]">analytics</span>
              <span>{t("match.scoreProgress")}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab("stats")}
              className={`flex-1 justify-center px-2 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors flex items-center gap-1 sm:gap-1.5 cursor-pointer shrink-0 ${
                activeDetailTab === "stats"
                  ? "bg-surface-container-high text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-secondary"
              }`}
            >
              <span className="material-symbols-outlined text-[14px] sm:text-[15px]">bar_chart</span>
              <span>{t("matchDetail.statsTab")}</span>
            </button>
            {match.sport_type === "Ultimate Frisbee" &&
              (canManageOfficial || Boolean(match.scores?.spirit?.home || match.scores?.spirit?.away)) && (
                <button
                  type="button"
                  onClick={() => setActiveDetailTab("spirit")}
                  className={`flex-1 justify-center px-2 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors flex items-center gap-1 sm:gap-1.5 cursor-pointer shrink-0 ${
                    activeDetailTab === "spirit"
                      ? "bg-surface-container-high text-text-primary shadow-sm"
                      : "text-text-muted hover:text-text-secondary"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-4 h-4 sm:w-[17px] sm:h-[17px] shrink-0"
                    aria-hidden="true"
                  >
                    <path d="m11 17 2 2a1 1 0 1 0 3-3" />
                    <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
                    <path d="m21 3 1 11h-2" />
                    <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
                    <path d="M3 4h8" />
                  </svg>
                  <span>Spirit</span>
                </button>
              )}
            {isTeamRosterSport(match.sport_type) && (
              <button
                type="button"
                onClick={() => setActiveDetailTab("lineups")}
                className={`flex-1 justify-center px-2 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors flex items-center gap-1 sm:gap-1.5 cursor-pointer shrink-0 ${
                  activeDetailTab === "lineups"
                    ? "bg-surface-container-high text-text-primary shadow-sm"
                    : "text-text-muted hover:text-text-secondary"
                }`}
              >
                <span className="material-symbols-outlined text-[14px] sm:text-[15px]">groups</span>
                <span>{t("matchDetail.lineupsTab")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveDetailTab("rules")}
              className={`flex-1 justify-center px-2 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors flex items-center gap-1 sm:gap-1.5 cursor-pointer shrink-0 ${
                activeDetailTab === "rules"
                  ? "bg-surface-container-high text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-secondary"
              }`}
            >
              <span className="material-symbols-outlined text-[14px] sm:text-[15px]">tune</span>
              <span>{t("match.matchRules")}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab("official")}
              className={`flex-1 justify-center px-2 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors flex items-center gap-1 sm:gap-1.5 cursor-pointer shrink-0 ${
                activeDetailTab === "official"
                  ? "bg-surface-container-high text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-secondary"
              }`}
            >
              <span className="material-symbols-outlined text-[14px] sm:text-[15px]">gavel</span>
              <span>{t("match.matchOfficial")}</span>
            </button>
          </div>
        </div>

        {/* TAB 1: SCORE PROGRESS */}
        {activeDetailTab === "progress" && (
          <div>
            {/* BASKETBALL QUARTER & POINT-BY-POINT BREAKDOWN */}
            {match.sport_type === "Basketball" && (() => {
          const bQuarters = match.scores?.basketball?.quarters || [];
          const currentPeriod = match.scores?.basketball?.period || "Q1";
          const periodOrder = ["Q1", "Q2", "Q3", "Q4", "OT"];
          const currentPeriodIdx = periodOrder.indexOf(currentPeriod);

          // Compute cumulative score across all scoring events
          let cumHome = 0;
          let cumAway = 0;
          const scoringEvents = (matchEvents || [])
            .filter((e: any) =>
              ["point_scored", "score", "point_won", "goal", "correct_score"].includes(e.event_data?.type)
            )
            .map((e: any, idx: number) => {
              const side = e.event_data?.side === "away" || e.event_data?.winner === 1 ? "away" : "home";
              const points = e.event_data?.type === "correct_score" ? -1 : Number(e.event_data?.points || 1);
              if (side === "home") cumHome = Math.max(0, cumHome + points);
              else cumAway = Math.max(0, cumAway + points);

              return {
                id: e.id || idx,
                basketIndex: idx + 1,
                side,
                points,
                period: e.event_data?.period || "Q1",
                desc: e.event_data?.desc,
                scoreAfter: { home: cumHome, away: cumAway },
              };
            });

          // Quarters specs to display
          const totalQuartersCount = Math.max(4, bQuarters.length);
          const quartersList: any[] = [];

          for (let qIdx = 0; qIdx < totalQuartersCount; qIdx++) {
            const qLabel = qIdx < 4 ? `Q${qIdx + 1}` : "OT";
            const qData = bQuarters[qIdx] || { home: 0, away: 0 };
            const qBaskets = scoringEvents.filter((ev: any) => ev.period === qLabel);

            // Calculate quarter points from data or from events
            const qHome = qData.home ?? qBaskets.filter((b) => b.side === "home").reduce((acc, b) => acc + b.points, 0);
            const qAway = qData.away ?? qBaskets.filter((b) => b.side === "away").reduce((acc, b) => acc + b.points, 0);
            
            const hasStarted = (qHome > 0 || qAway > 0) || qBaskets.length > 0 || (match.status === "ongoing" && qIdx <= (currentPeriodIdx >= 0 ? currentPeriodIdx : 0));
            const isLive = match.status === "ongoing" && currentPeriod === qLabel;

            if (hasStarted || match.status === "completed") {
              const threesCount = qBaskets.filter((b: any) => b.points === 3).length;
              const twosCount = qBaskets.filter((b: any) => b.points === 2).length;
              const onesCount = qBaskets.filter((b: any) => b.points === 1).length;

              const qQuarterName =
                qIdx === 0
                  ? t("match.quarter1")
                  : qIdx === 1
                  ? t("match.quarter2")
                  : qIdx === 2
                  ? t("match.quarter3")
                  : qIdx === 3
                  ? t("match.quarter4")
                  : t("match.overtime");

              quartersList.push({
                quarterNumber: qIdx + 1,
                quarterLabel: qLabel,
                quarterName: qQuarterName,
                home: qHome,
                away: qAway,
                isLive,
                baskets: qBaskets,
                threesCount,
                twosCount,
                onesCount,
                totalBaskets: qBaskets.length,
              });
            }
          }

          if (quartersList.length === 0) return null;

          const allExpanded = quartersList.every((q) => expandedSets[q.quarterNumber]);
          const toggleAllQuarters = () => {
            const nextState: Record<number, boolean> = {};
            quartersList.forEach((q) => {
              nextState[q.quarterNumber] = !allExpanded;
            });
            setExpandedSets(nextState);
          };

          return (
            <div className="bg-surface-container rounded-2xl p-5 border border-outline-variant">
              <div className="flex items-center justify-between gap-4 mb-5">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-text-muted text-[18px]">analytics</span>
                  <div>
                    <h3 className="font-semibold text-sm text-text-primary">
                      {t("match.quarterBreakdown")}
                    </h3>
                    <p className="text-xs text-text-muted">
                      {t("match.clickQuarterHint")}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={toggleAllQuarters}
                  className="text-xs font-medium text-text-secondary hover:text-text-primary transition-colors px-2 py-1 cursor-pointer"
                >
                  {allExpanded ? t("match.collapseAll") : t("match.expandAll")}
                </button>
              </div>

              {/* List of Quarters */}
              <div className="space-y-3">
                {quartersList.map((q) => {
                  const isExpanded = Boolean(expandedSets[q.quarterNumber]);

                  return (
                    <div
                      key={q.quarterNumber}
                      className="bg-surface-container-high/60 rounded-xl border border-outline-variant overflow-hidden"
                    >
                      {/* Collapsed Quarter Header */}
                      <button
                        type="button"
                        onClick={() => toggleSetExpanded(q.quarterNumber)}
                        className="w-full p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-surface-container-high transition-colors cursor-pointer"
                      >
                        {/* Left: Quarter and Score */}
                        <div className="flex items-center gap-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-surface-container font-mono text-xs font-semibold text-text-secondary border border-outline-variant">
                            {q.quarterLabel}
                          </span>
                          <span className="text-xs font-medium text-text-muted">
                            {q.quarterName}
                          </span>
                          <span className="font-mono tabular-nums text-sm font-semibold text-text-primary">
                            {q.home} - {q.away}
                          </span>
                          {q.isLive && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-surface-container border border-outline-variant text-text-primary flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                              Live
                            </span>
                          )}
                        </div>

                        {/* Right: Quick Stats & Chevron */}
                        <div className="flex items-center gap-3 self-end sm:self-auto">
                          <div className="flex items-center gap-1.5 text-xs">
                            {q.threesCount > 0 && (
                              <span
                                className="px-2 py-0.5 rounded-md bg-surface-container border border-outline-variant font-mono text-text-secondary text-[11px]"
                                title="Triplos convertidos"
                              >
                                {q.threesCount} 3PT
                              </span>
                            )}
                            {q.twosCount > 0 && (
                              <span
                                className="px-2 py-0.5 rounded-md bg-surface-container border border-outline-variant font-mono text-text-secondary text-[11px]"
                                title="Cestos de 2 pontos convertidos"
                              >
                                {q.twosCount} 2PT
                              </span>
                            )}
                            {q.onesCount > 0 && (
                              <span
                                className="px-2 py-0.5 rounded-md bg-surface-container border border-outline-variant font-mono text-text-secondary text-[11px]"
                                title={t("match.freeThrowsConverted")}
                              >
                                {q.onesCount} FT
                              </span>
                            )}
                            {q.totalBaskets > 0 && (
                              <span className="text-[11px] text-text-muted font-sans ml-1">
                                ({q.totalBaskets} {t("match.shots")})
                              </span>
                            )}
                          </div>

                          <span
                            className={`material-symbols-outlined text-text-muted text-[18px] transition-transform duration-200 ml-1 ${
                              isExpanded ? "rotate-180 text-text-primary" : ""
                            }`}
                          >
                            expand_more
                          </span>
                        </div>
                      </button>

                      {/* Expanded Section: Play-by-Play Table */}
                      {isExpanded && (
                        <div className="px-4 pb-4 pt-2 border-t border-outline-variant">
                          {q.baskets.length > 0 ? (
                            <div className="mt-2 overflow-x-auto rounded-lg border border-outline-variant/60">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-surface-container-high/60 text-[11px] font-medium text-text-muted border-b border-outline-variant/60">
                                  <tr>
                                    <th className="py-2 px-3">{t("common.score")}</th>
                                    <th className="py-2 px-3">{t("common.team")}</th>
                                    <th className="py-2 px-3">{t("common.format")}</th>
                                    <th className="py-2 px-3 text-right">{t("common.pointsLabel")}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-outline-variant/40 font-sans">
                                  {q.baskets.map((b: any, bIdx: number) => {
                                    const isHome = b.side === "home";
                                    const teamName = isHome
                                      ? match.participants?.[0]?.name || "Home"
                                      : match.participants?.[1]?.name || "Away";
                                    const actionType =
                                      b.points === 3
                                        ? "3-Pointer"
                                        : b.points === 2
                                        ? "2-Pointer"
                                        : b.points === 1
                                        ? "Free Throw"
                                        : "Correction";

                                    return (
                                      <tr key={bIdx} className="hover:bg-surface-container-high/40 transition-colors">
                                        <td className="py-2 px-3 font-digital text-sm text-text-primary tracking-wide">
                                          {b.scoreAfter.home} - {b.scoreAfter.away}
                                        </td>
                                        <td className="py-2 px-3 font-medium text-text-primary">
                                          <span>{teamName}</span>
                                        </td>
                                        <td className="py-2 px-3 text-text-muted">
                                          {actionType}
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-text-primary">
                                          {b.points > 0 ? `+${b.points}` : b.points}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <div className="pt-2 text-xs text-text-muted">
                              {t("match.quarterFinishedWith")}{" "}
                              <strong className="text-text-primary font-digital text-sm">
                                {q.home} - {q.away}
                              </strong>
                              .
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* SET, GAME & POINT-BY-POINT BREAKDOWN (VOLLEYBALL & TENNIS) */}
        {match.sport_type !== "Basketball" && !isGoalBasedSport(match.sport_type) && (() => {
          const richSets =
            Array.isArray(match.scores?.sets) && match.scores.sets.length === setsData.length
              ? match.scores.sets
              : null;
          const completedSetsWithGames = setsData.map((s: any, idx: number) => {
            const rich = richSets?.[idx];
            return {
              setNumber: idx + 1,
              home: s.home ?? s.team1 ?? 0,
              away: s.away ?? s.team2 ?? 0,
              tiebreak: s.tiebreak ?? rich?.tiebreak,
              gamesHistory: Array.isArray(s.games_history)
                ? s.games_history
                : Array.isArray(rich?.games_history)
                ? rich.games_history
                : [],
              ralliesHistory: Array.isArray(s.rallies_history)
                ? s.rallies_history
                : Array.isArray(rich?.rallies_history)
                ? rich.rallies_history
                : [],
              pointsProgression: Array.isArray(s.points_progression)
                ? s.points_progression
                : Array.isArray(rich?.points_progression)
                ? rich.points_progression
                : [],
              isLive: false,
            };
          });

          const liveSetGames = Array.isArray(match.scores?.tennis?.current_set_games)
            ? match.scores.tennis.current_set_games
            : [];
          const liveGamePoints = Array.isArray(match.scores?.tennis?.current_game_points)
            ? match.scores.tennis.current_game_points
            : [];
          const liveVballRallies = Array.isArray(match.scores?.volleyball?.current_set_rallies)
            ? match.scores.volleyball.current_set_rallies
            : [];
          const liveVballPoints = Array.isArray(match.scores?.volleyball?.current_set_points)
            ? match.scores.volleyball.current_set_points
            : [];

          if (
            match.status === "ongoing" &&
            (liveSetGames.length > 0 || liveGamePoints.length > 0 || liveVballRallies.length > 0)
          ) {
            completedSetsWithGames.push({
              setNumber: completedSetsWithGames.length + 1,
              home:
                match.sport_type === "Tennis" || match.sport_type === "Padel"
                  ? match.scores?.tennis?.games?.[0] ?? 0
                  : match.scores?.current?.home ?? 0,
              away:
                match.sport_type === "Tennis" || match.sport_type === "Padel"
                  ? match.scores?.tennis?.games?.[1] ?? 0
                  : match.scores?.current?.away ?? 0,
              tiebreak: null,
              gamesHistory: [
                ...liveSetGames,
                ...(liveGamePoints.length > 0
                  ? [
                      {
                        game_number: liveSetGames.length + 1,
                        server: match.scores?.serving_index ?? 0,
                        winner: null,
                        is_break: false,
                        is_tiebreak: Boolean(match.scores?.tennis?.is_tiebreak),
                        games_after: {
                          home: match.scores?.tennis?.games?.[0] ?? 0,
                          away: match.scores?.tennis?.games?.[1] ?? 0,
                        },
                        points_progression: liveGamePoints,
                        is_in_progress: true,
                      },
                    ]
                  : []),
              ],
              ralliesHistory: liveVballRallies,
              pointsProgression: liveVballPoints,
              isLive: true,
            });
          }

          if (completedSetsWithGames.length === 0) return null;

          const isVolleyballLike =
            isRallySetSport(match.sport_type) || match.sport_type === "beach_volleyball";

          const orderedSets = [...completedSetsWithGames].reverse();

          const allExpanded = orderedSets.every(
            (s, idx) => expandedSets[s.setNumber] ?? idx === 0
          );

          const toggleAll = () => {
            const nextState: Record<number, boolean> = {};
            orderedSets.forEach((s) => {
              nextState[s.setNumber] = !allExpanded;
            });
            setExpandedSets(nextState);
          };

          const setTimeoutEvents = (matchEvents || []).filter(
            (ev: any) => ev?.event_data?.type === "timeout"
          );

          return (
            <div className="bg-surface-container rounded-2xl p-5 border border-outline-variant">
              <div className="flex items-center justify-between gap-4 mb-4">
                <h3 className="font-semibold text-sm text-text-primary">
                  {isVolleyballLike
                    ? t("match.setBreakdown")
                    : t("match.setGameBreakdown")}
                </h3>

                <button
                  type="button"
                  onClick={toggleAll}
                  className="text-xs font-medium text-text-muted hover:text-text-primary transition-colors px-2 py-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {allExpanded ? t("match.collapseAll") : t("match.expandAll")}
                </button>
              </div>

              {/* Expandable/Collapsible List of Sets (newest/live first) */}
              <div className="space-y-3">
                {orderedSets.map((s, sIdx) => {
                  const isExpanded = expandedSets[s.setNumber] ?? sIdx === 0;
                  const ralliesCount = s.ralliesHistory.length;
                  const sideoutsCount = s.ralliesHistory.filter((r: any) => r.is_sideout).length;
                  const servicePointsCount = s.ralliesHistory.filter((r: any) => !r.is_sideout).length;
                  const matchingTimeouts = setTimeoutEvents.filter(
                    (ev: any) =>
                      ev.event_data?.set === s.setNumber ||
                      (!ev.event_data?.set && orderedSets.length === 1)
                  );

                  return (
                    <div
                      key={s.setNumber}
                      className="bg-surface-container-high/60 rounded-xl border border-outline-variant overflow-hidden"
                    >
                      {/* Collapsed Set Header (Clickable) */}
                      <button
                        type="button"
                        onClick={() => toggleSetExpanded(s.setNumber)}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-container-high transition-colors cursor-pointer"
                      >
                        {/* Left: Set, Score, and Live dot */}
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-semibold text-text-primary whitespace-nowrap">
                            Set {s.setNumber}
                          </span>
                          <span className="text-text-muted text-xs">·</span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-text-primary whitespace-nowrap">
                            {s.home} - {s.away}
                          </span>
                          {s.tiebreak && (
                            <span className="text-[11px] font-mono text-text-muted font-medium">
                              [{Math.min(s.tiebreak.home, s.tiebreak.away)}]
                            </span>
                          )}
                          {s.isLive && (
                            <>
                              <span className="text-text-muted text-xs">·</span>
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-primary whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                {t("status.live")}
                              </span>
                            </>
                          )}
                        </div>

                        {/* Right: Compact inline stats + Chevron */}
                        <div className="flex items-center gap-2 shrink-0">
                          {isVolleyballLike ? (
                            <span className="text-[11px] font-mono tabular-nums text-text-muted whitespace-nowrap">
                              {ralliesCount} {t("matchDetail.ralliesLabel")} · {servicePointsCount} srv
                            </span>
                          ) : (
                            <span className="text-[11px] font-mono tabular-nums text-text-muted whitespace-nowrap">
                              {t("match.gamesCount", { count: s.gamesHistory.length })}
                              {s.gamesHistory.filter((g: any) => g.is_break).length > 0
                                ? ` · ${t("match.breaksCount", {
                                    count: s.gamesHistory.filter((g: any) => g.is_break).length,
                                  })}`
                                : ""}
                            </span>
                          )}

                          <span
                            className={`material-symbols-outlined text-text-muted text-[18px] transition-transform duration-200 ${
                              isExpanded ? "rotate-180 text-text-primary" : ""
                            }`}
                          >
                            expand_more
                          </span>
                        </div>
                      </button>

                      {/* Expanded Section: Evolution of the score */}
                      {isExpanded && (
                        <div className="px-4 pb-4 pt-2 border-t border-outline-variant">
                          {isVolleyballLike ? (
                            s.pointsProgression.length > 0 || s.ralliesHistory.length > 0 ? (
                              <div className="pt-1">
                                <ScoreProgressionRow
                                  points={
                                    s.pointsProgression.length > 0
                                      ? s.pointsProgression
                                      : s.ralliesHistory.map(
                                          (r: any) =>
                                            `${r.score_after?.home ?? 0}-${r.score_after?.away ?? 0}`
                                        )
                                  }
                                  ralliesHistory={s.ralliesHistory}
                                  timeoutEvents={matchingTimeouts}
                                  teamAName={
                                    formatTeamOrPlayerName(match.participants?.[0]?.name) || "Team 1"
                                  }
                                  teamBName={
                                    formatTeamOrPlayerName(match.participants?.[1]?.name) || "Team 2"
                                  }
                                  locale={locale}
                                />
                              </div>
                            ) : (
                              <div className="pt-2 text-xs text-text-muted">
                                {t("match.setFinishedWith")}{" "}
                                <strong className="text-text-primary font-digital text-sm">
                                  {s.home} - {s.away}
                                </strong>
                                .
                              </div>
                            )
                          ) : (
                            /* Tennis Games History */
                            s.gamesHistory.length > 0 ? (
                              <div className="space-y-3 pt-2">
                                {s.gamesHistory.map((g: any, gIdx: number) => {
                                  const serverName =
                                    formatTeamOrPlayerName(match.participants?.[g.server]?.name) ||
                                    `Player ${(g.server ?? 0) + 1}`;
                                  const winnerName =
                                    g.winner !== null && g.winner !== undefined
                                      ? formatTeamOrPlayerName(match.participants?.[g.winner]?.name) ||
                                        `Player ${g.winner + 1}`
                                      : t("match.inProgress");

                                  return (
                                    <div
                                      key={gIdx}
                                      className="bg-surface-container rounded-xl p-3 border border-outline-variant flex flex-col gap-2"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                          <span className="px-2 py-0.5 rounded-md bg-surface-container-high font-mono text-xs font-semibold text-text-primary border border-outline-variant">
                                            {g.is_tiebreak ? "TIEBREAK" : `Game ${g.game_number}`}
                                          </span>
                                          <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                                            <SportIcon
                                              sport="Tennis"
                                              className="text-text-muted text-[14px]"
                                            />
                                            {serverName} {t("match.serving")}
                                          </span>
                                          {g.is_break && (
                                            <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-text-secondary border border-outline-variant font-mono text-[10px] uppercase tracking-wider">
                                              Break
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-3">
                                          <span className="text-xs text-text-muted">
                                            {t("match.wonBy")} <strong className="text-text-primary font-medium">{winnerName}</strong>
                                          </span>
                                          <span className="px-2.5 py-0.5 rounded-md bg-surface-container-high border border-outline-variant font-mono text-xs font-semibold text-text-primary">
                                            {g.games_after?.home ?? 0} - {g.games_after?.away ?? 0}
                                          </span>
                                        </div>
                                      </div>

                                      {Array.isArray(g.points_progression) &&
                                        g.points_progression.length > 0 && (
                                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                            <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted mr-1">
                                              {t("match.points")}:
                                            </span>
                                            {g.points_progression.map((pt: string, ptIdx: number) => {
                                              const isLast = ptIdx === g.points_progression.length - 1;
                                              const isDeuceOrAd =
                                                pt === "40-40" || pt === "AD-40" || pt === "40-AD";
                                              return (
                                                <span
                                                  key={ptIdx}
                                                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] ${
                                                    isLast && !g.is_in_progress
                                                      ? "bg-text-primary text-surface-container-lowest font-bold"
                                                      : isDeuceOrAd
                                                      ? "bg-surface-container-highest text-text-primary border border-outline font-semibold"
                                                      : "bg-surface-container-high text-text-secondary border border-outline-variant font-medium"
                                                  }`}
                                                >
                                                  {pt}
                                                </span>
                                              );
                                            })}
                                          </div>
                                        )}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="pt-2 text-xs text-text-muted">
                                {t("match.setFinishedWith")}{" "}
                                <strong className="text-text-primary font-mono">
                                  {s.home} - {s.away}
                                </strong>
                                .
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* FOOTBALL MATCH EVENTS & BREAKDOWN */}
        {isGoalBasedSport(match.sport_type) && (() => {
          const footballGoals: any[] = [];
          const footballTimeline: any[] = [];
          for (const e of matchEvents || []) {
            const tType = e.event_data?.type;
            if (tType === "goal") {
              footballGoals.push(e);
              footballTimeline.push(e);
            } else if (tType === "card" || tType === "substitution") {
              footballTimeline.push(e);
            } else if (tType === "correct_goal" || tType === "goal_reverted") {
              const revertSide = e.event_data?.side || "home";
              const lastIdx = footballGoals.findLastIndex(
                (g: any) => (g.event_data?.side || "home") === revertSide
              );
              if (lastIdx !== -1) {
                footballGoals.splice(lastIdx, 1);
              }
              const lastTimelineIdx = footballTimeline.findLastIndex(
                (g: any) => g.event_data?.type === "goal" && (g.event_data?.side || "home") === revertSide
              );
              if (lastTimelineIdx !== -1) {
                footballTimeline.splice(lastTimelineIdx, 1);
              }
            }
          }
          const fbStats = match.scores?.football || {};

          return (
            <div className="bg-surface-container rounded-2xl border border-outline-variant overflow-hidden">
              <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <SportIcon sport={match.sport_type || "Football"} className="text-text-muted text-[16px] shrink-0" />
                  <h3 className="font-semibold text-sm text-text-primary truncate">
                    {t("match.scoreProgress")}
                  </h3>
                </div>
                <p className="text-xs text-text-muted shrink-0">
                  {(() => {
                    const cardCount = footballTimeline.filter((e: any) => e.event_data?.type === "card").length;
                    const subCount = footballTimeline.filter((e: any) => e.event_data?.type === "substitution").length;
                    const goalCount = footballGoals.length;
                    if (goalCount === 0 && cardCount === 0 && subCount === 0) {
                      return t("matchDetail.noEventsYet");
                    }
                    const parts: string[] = [];
                    if (goalCount > 0) {
                      parts.push(
                        `${goalCount} ${goalCount === 1 ? t("matchDetail.goalOne") : t("matchDetail.goalMany")}`
                      );
                    }
                    if (cardCount > 0) {
                      parts.push(
                        `${cardCount} ${cardCount === 1 ? t("matchDetail.cardOne") : t("matchDetail.cardMany")}`
                      );
                    }
                    if (subCount > 0) {
                      parts.push(
                        `${subCount} ${subCount === 1 ? t("matchDetail.subOne") : t("matchDetail.subMany")}`
                      );
                    }
                    return parts.join(" · ");
                  })()}
                </p>
              </div>

              {/* Goals, Cards & Substitutions Chronological Feed */}
              {footballTimeline.length > 0 ? (
                <div>
                  <div className="py-1.5 text-xs">
                    {(() => {
                      let runHome = 0;
                      let runAway = 0;
                      const withScores = footballTimeline.map((ev: any) => {
                        const t = ev.event_data?.type;
                        const s = ev.event_data?.side || "home";
                        let scoreAfter: string | null = null;
                        if (t !== "card" && t !== "substitution") {
                          if (s === "away") runAway += 1;
                          else runHome += 1;
                          scoreAfter = `${runHome} - ${runAway}`;
                        }
                        return { ev, scoreAfter };
                      });
                      return [...withScores].reverse().map(({ ev, scoreAfter }, evIdx: number) => {
                      const side = ev.event_data?.side || "home";
                      const isHome = side === "home";
                      const isCard = ev.event_data?.type === "card";
                      const isSub = ev.event_data?.type === "substitution";
                      const cardColor = ev.event_data?.card === "red" ? "red" : "yellow";
                      const minute = ev.event_data?.minute
                        ? `${ev.event_data.minute}'`
                        : `#${footballTimeline.length - evIdx}`;
                      const teamName = formatTeamOrPlayerName(
                        match.participants?.[isHome ? 0 : 1]?.name
                      ) || (isHome ? "Team 1" : "Team 2");
                      const scorerName = ev.event_data?.scorer_name;
                      const assistName = ev.event_data?.assist_name;
                      const bookedPlayerName = ev.event_data?.player_name;
                      const playerOut = ev.event_data?.player_out;
                      const playerIn = ev.event_data?.player_in;

                      const eventLabel = isCard
                        ? cardColor === "red"
                          ? t("matchDetail.redCard")
                          : t("matchDetail.yellowCard")
                        : isSub
                        ? t("matchDetail.substitution")
                        : scoreAfter || t("matchDetail.goal");

                      const canEditGoal = Boolean(canManageOfficial && !isCard && !isSub && ev.id);
                      const canEditCard = Boolean(canManageOfficial && isCard && ev.id);
                      const canEditRow = canEditGoal || canEditCard;
                      const isFirst = evIdx === 0;
                      const isLast = evIdx === footballTimeline.length - 1;

                      return (
                        <div
                          key={ev.id || evIdx}
                          onClick={
                            canEditRow
                              ? () =>
                                  setEditingGoalEvent({
                                    id: ev.id,
                                    side: side === "away" ? "away" : "home",
                                    minute: ev.event_data?.minute,
                                    kind: isCard ? "card" : "goal",
                                    scorer_name: scorerName,
                                    assist_name: assistName,
                                    player_name: bookedPlayerName,
                                  })
                              : undefined
                          }
                          role={canEditRow ? "button" : undefined}
                          tabIndex={canEditRow ? 0 : undefined}
                          onKeyDown={
                            canEditRow
                              ? (e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setEditingGoalEvent({
                                      id: ev.id,
                                      side: side === "away" ? "away" : "home",
                                      minute: ev.event_data?.minute,
                                      kind: isCard ? "card" : "goal",
                                      scorer_name: scorerName,
                                      assist_name: assistName,
                                      player_name: bookedPlayerName,
                                    });
                                  }
                                }
                              : undefined
                          }
                          className={`group px-4 flex items-stretch justify-between gap-3 hover:bg-surface-container-high/30 transition-colors min-h-[42px] ${
                            canEditRow ? "cursor-pointer" : ""
                          }`}
                        >
                          <div className="flex items-stretch gap-3 min-w-0 flex-1">
                            <span className="w-8 font-mono tabular-nums text-text-muted text-[11px] shrink-0 flex items-center justify-end">
                              {minute}
                            </span>
                            <div className="w-6 shrink-0 flex flex-col items-center">
                              <div
                                className={`w-px flex-1 ${
                                  isFirst ? "bg-transparent" : "bg-outline-variant/60"
                                }`}
                              />
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${
                                  isFirst
                                    ? "bg-surface-container-high border-outline text-text-primary"
                                    : "bg-surface-container border-outline-variant/80 text-text-secondary"
                                }`}
                              >
                                {isCard ? (
                                  <span
                                    className={`w-2 h-3 rounded-[2px] inline-block shrink-0 ${
                                      cardColor === "red" ? "bg-rose-500" : "bg-amber-400"
                                    }`}
                                  />
                                ) : isSub ? (
                                  <span className="material-symbols-outlined text-[13px] text-text-secondary shrink-0">swap_horiz</span>
                                ) : ev.event_data?.type === "timeout" ? (
                                  <span className="material-symbols-outlined text-[13px] text-text-secondary shrink-0">pause</span>
                                ) : ev.event_data?.type === "period_change" ? (
                                  <span className="material-symbols-outlined text-[13px] text-text-secondary shrink-0">flag</span>
                                ) : (
                                  <SportIcon sport={match.sport_type || "Football"} className="text-[13px] shrink-0" />
                                )}
                              </div>
                              <div
                                className={`w-px flex-1 ${
                                  isLast ? "bg-transparent" : "bg-outline-variant/60"
                                }`}
                              />
                            </div>
                            <div className="min-w-0 py-2.5 flex items-center flex-wrap gap-x-1.5">
                              <span className="font-medium text-text-primary">
                                {teamName}
                              </span>
                              {isCard && bookedPlayerName && (
                                <span className="text-text-secondary">
                                  · {bookedPlayerName}
                                </span>
                              )}
                              {!isCard && !isSub && scorerName && (
                                <span className="text-text-secondary">
                                  · {scorerName}
                                  {assistName ? ` (ast. ${assistName})` : ""}
                                </span>
                              )}
                              {canEditCard && !bookedPlayerName && (
                                <span className="text-text-muted/70 group-hover:text-text-secondary transition-colors">
                                  · {t("matchDetail.addPlayer")}
                                </span>
                              )}
                              {canEditGoal && !scorerName && (
                                <span className="text-text-muted/70 group-hover:text-text-secondary transition-colors">
                                  · {t("matchDetail.addScorer")}
                                </span>
                              )}
                              {isSub && (playerIn || playerOut) && (
                                <span className="text-text-secondary">
                                  · {playerIn ? `↑ ${playerIn}` : ""}
                                  {playerOut ? ` ↓ ${playerOut}` : ""}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 py-2.5">
                            {((canEditGoal && scorerName) || (canEditCard && bookedPlayerName)) && (
                              <span className="material-symbols-outlined text-[14px] text-text-muted opacity-0 group-hover:opacity-100 transition-opacity">
                                edit
                              </span>
                            )}
                            <span className={`text-[11px] font-medium ${!isCard && !isSub && scoreAfter ? "font-mono tabular-nums text-text-primary text-xs font-semibold" : "text-text-muted"}`}>
                              {eventLabel}
                            </span>
                          </div>
                        </div>
                      );
                    });
                    })()}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-surface-container-high/20 border border-outline-variant text-center text-xs text-text-muted">
                  {t("matchDetail.noEventsLiveHint")}
                </div>
              )}
            </div>
          );
        })()}

          </div>
        )}

        {/* TAB 2: TEAM LINEUPS */}
        {activeDetailTab === "lineups" && isTeamRosterSport(match.sport_type) && (() => {
          const homeRoster: RosterPlayer[] = Array.isArray(match.participants?.[0]?.players)
            ? match.participants[0].players
            : [];
          const awayRoster: RosterPlayer[] = Array.isArray(match.participants?.[1]?.players)
            ? match.participants[1].players
            : [];
          const teams = [
            {
              name: formatTeamOrPlayerName(match.participants?.[0]?.name) || t("matchDetail.team1"),
              players: homeRoster,
            },
            {
              name: formatTeamOrPlayerName(match.participants?.[1]?.name) || t("matchDetail.team2"),
              players: awayRoster,
            },
          ];

          return (
            <div className="bg-surface-container rounded-2xl p-5 border border-outline-variant space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-text-muted text-[18px]">groups</span>
                  <h3 className="font-semibold text-sm text-text-primary">
                    {t("matchDetail.teamLineups")}
                  </h3>
                </div>
                {canManageOfficial && (
                  <button
                    type="button"
                    onClick={() => {
                      if (subscriptionTier !== "pro") {
                        setIsUpgradeModalOpen(true);
                        return;
                      }
                      setIsRosterModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                  >
                    {subscriptionTier !== "pro" && (
                      <span className="material-symbols-outlined text-[13px] text-text-muted">lock</span>
                    )}
                    <span>
                      {homeRoster.length === 0 && awayRoster.length === 0
                        ? t("matchDetail.addRoster")
                        : t("matchDetail.editRoster")}
                    </span>
                    {subscriptionTier !== "pro" && (
                      <span className="text-[10px] font-mono text-text-muted">· PRO</span>
                    )}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {teams.map((team, idx) => {
                  const { starters, subs, hasRoles } = splitRosterByRole(team.players);
                  const renderRows = (list: RosterPlayer[]) => (
                    <div className="divide-y divide-outline-variant border border-outline-variant rounded-lg overflow-hidden bg-surface-container/60">
                      {list.map((p, pIdx) => (
                        <div
                          key={p.id || `${p.name}-${pIdx}`}
                          className="flex items-center gap-3 px-3 py-2 text-xs"
                        >
                          <span className="w-7 font-mono tabular-nums text-[11px] text-text-muted shrink-0">
                            {p.number !== undefined ? p.number : "–"}
                          </span>
                          <span className="text-text-primary truncate">{p.name}</span>
                        </div>
                      ))}
                    </div>
                  );

                  return (
                    <div
                      key={idx}
                      className="rounded-xl bg-surface-container-low/60 border border-outline-variant p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-text-primary truncate">
                          {team.name}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-text-muted">
                          {team.players.length}
                        </span>
                      </div>

                      {team.players.length === 0 ? (
                        <p className="text-xs text-text-muted py-2">
                          {t("matchDetail.noPlayersAdded")}
                        </p>
                      ) : hasRoles ? (
                        <div className="space-y-3">
                          {starters.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] text-text-muted">
                                <span>{t("matchDetail.starters")}</span>
                                <span className="font-mono tabular-nums">{starters.length}</span>
                              </div>
                              {renderRows(starters)}
                            </div>
                          )}
                          {subs.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] text-text-muted">
                                <span>{t("matchDetail.substitutes")}</span>
                                <span className="font-mono tabular-nums">{subs.length}</span>
                              </div>
                              {renderRows(subs)}
                            </div>
                          )}
                        </div>
                      ) : (
                        renderRows(team.players)
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* TAB 2B: SPIRIT OF THE GAME (ULTIMATE FRISBEE) */}
        {activeDetailTab === "spirit" && match.sport_type === "Ultimate Frisbee" && (
          <SpiritScoreCard
            matchId={matchIdStr}
            matchScores={match.scores}
            teamNames={[
              formatTeamOrPlayerName(match.participants?.[0]?.name) || "Team 1",
              formatTeamOrPlayerName(match.participants?.[1]?.name) || "Team 2",
            ]}
            canEdit={Boolean(canManageOfficial)}
            onSaved={(nextScores) =>
              setMatch((prev: any) => (prev ? { ...prev, scores: nextScores } : prev))
            }
          />
        )}

        {/* TAB 2: MATCH RULES */}
        {activeDetailTab === "rules" && (
          <div className="bg-surface-container rounded-2xl p-6 border border-outline-variant">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-text-muted text-[18px]">tune</span>
                <h3 className="font-semibold text-sm text-text-primary">{t("match.matchRules")}</h3>
              </div>
              {isOrganizer && !match.tournament_id && (
                <button
                  onClick={() => setIsRuleModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary border border-outline-variant transition-colors text-xs font-medium cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">edit</span>
                  {t("match.editRules")}
                </button>
              )}
            </div>

            {match.sport_type === "Basketball" ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("common.format")}</p>
                  <p className="font-semibold text-sm text-text-primary">
                    {rules?.quarters_count || 4} Quarters ({rules?.quarter_minutes || 10} min)
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.shotClock")}</p>
                  <p className="font-semibold text-sm text-text-primary">
                    {t("match.secondsCount", { count: rules?.shot_clock_seconds || 24 })}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.overtime")}</p>
                  <p className="font-semibold text-sm text-text-primary">
                    {t("match.minutesCount", { count: rules?.overtime_minutes || 5 })}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.teamFoulsBonus")}</p>
                  <p className="font-semibold text-sm text-text-primary">
                    {t("match.foulsPerQuarter", { count: rules?.fouls_bonus || 5 })}
                  </p>
                </div>
                {(match.sport_type === "Volleyball") && (
                  <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant col-span-2">
                    <p className="text-[11px] font-medium text-text-muted mb-1">
                      {t("matchDetail.subsPerTeamPerSet")}
                    </p>
                    <p className="font-semibold text-sm text-text-primary">
                      {typeof rules?.max_substitutions === "number" && rules.max_substitutions > 0
                        ? rules.max_substitutions
                        : t("matchDetail.unlimited")}
                    </p>
                  </div>
                )}
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant col-span-2">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.venueCourt")}</p>
                  <p className="font-semibold text-sm text-text-primary">{match.court || "TBD"}</p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">
                    {locale === "pt" ? "Cidade" : locale === "es" ? "Ciudad" : "City"}
                  </p>
                  <p className="font-semibold text-sm text-text-primary">
                    {match.location_city || "—"}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">
                    {locale === "pt" ? "País" : locale === "es" ? "País" : "Country"}
                  </p>
                  <p className="font-semibold text-sm text-text-primary">
                    {match.location_country || "—"}
                  </p>
                </div>
              </div>
            ) : isGoalBasedSport(match.sport_type) ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("common.format")}</p>
                  <p className="font-semibold text-sm text-text-primary">
                    {t("match.twoHalves", { min: rules?.half_minutes || 45 })}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.totalDuration")}</p>
                  <p className="font-semibold text-sm text-text-primary">
                    {t("match.stoppageDuration", { min: (rules?.half_minutes || 45) * 2 })}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant col-span-2">
                  <p className="text-[11px] font-medium text-text-muted mb-1">
                    {t("matchDetail.tieBreaker")}
                  </p>
                  <p className="font-semibold text-sm text-text-primary">
                    {(() => {
                      const tb = rules?.tie_breaker || "none";
                      const etMin = rules?.extra_time_minutes || 15;
                      if (tb === "extra_time") {
                        return t("matchDetail.extraTimeOnly", { min: etMin });
                      }
                      if (tb === "penalties") {
                        return t("matchDetail.penalties");
                      }
                      if (tb === "extra_time_and_penalties") {
                        return t("matchDetail.extraTimeAndPenalties", { min: etMin });
                      }
                      return t("matchDetail.endsAfterRegularTime");
                    })()}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant col-span-2">
                  <p className="text-[11px] font-medium text-text-muted mb-1">
                    {t("matchDetail.subsPerTeam")}
                  </p>
                  <p className="font-semibold text-sm text-text-primary">
                    {typeof rules?.max_substitutions === "number" && rules.max_substitutions > 0
                      ? rules.max_substitutions
                      : t("matchDetail.unlimited")}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant col-span-2">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.venueStadium")}</p>
                  <p className="font-semibold text-sm text-text-primary">{match.court || "TBD"}</p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">
                    {locale === "pt" ? "Cidade" : locale === "es" ? "Ciudad" : "City"}
                  </p>
                  <p className="font-semibold text-sm text-text-primary">
                    {match.location_city || "—"}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">
                    {locale === "pt" ? "País" : locale === "es" ? "País" : "Country"}
                  </p>
                  <p className="font-semibold text-sm text-text-primary">
                    {match.location_country || "—"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("common.format")}</p>
                  <p className="font-semibold text-sm text-text-primary">{t("match.bestOfSets", { count: rules?.max_sets || 3 })}</p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.scoreTarget")}</p>
                  <p className="font-semibold text-sm text-text-primary">
                    {match.sport_type === "Tennis" || match.sport_type === "Padel"
                      ? t("match.gamesCountTiebreak")
                      : t("match.pointsCount", { count: rules?.points_per_set || 21 })}
                  </p>
                </div>
                {(match.sport_type === "Padel" || rules?.no_ad !== undefined) && (
                  <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant col-span-2">
                    <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.advantageRule")}</p>
                    <p className="font-semibold text-sm text-text-primary flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-text-muted text-[16px]">stars</span>
                      {rules?.no_ad ? t("match.goldenPoint") : t("match.standardAd")}
                    </p>
                  </div>
                )}
                {(match.sport_type === "Volleyball") && (
                  <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant col-span-2">
                    <p className="text-[11px] font-medium text-text-muted mb-1">
                      {t("matchDetail.subsPerTeamPerSet")}
                    </p>
                    <p className="font-semibold text-sm text-text-primary">
                      {typeof rules?.max_substitutions === "number" && rules.max_substitutions > 0
                        ? rules.max_substitutions
                        : t("matchDetail.unlimited")}
                    </p>
                  </div>
                )}
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant col-span-2">
                  <p className="text-[11px] font-medium text-text-muted mb-1">{t("match.venueCourt")}</p>
                  <p className="font-semibold text-sm text-text-primary">{match.court || "TBD"}</p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">
                    {locale === "pt" ? "Cidade" : locale === "es" ? "Ciudad" : "City"}
                  </p>
                  <p className="font-semibold text-sm text-text-primary">
                    {match.location_city || "—"}
                  </p>
                </div>
                <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                  <p className="text-[11px] font-medium text-text-muted mb-1">
                    {locale === "pt" ? "País" : locale === "es" ? "País" : "Country"}
                  </p>
                  <p className="font-semibold text-sm text-text-primary">
                    {match.location_country || "—"}
                  </p>
                </div>
              </div>
            )}
            {getMatchEventName(match) && (
              <div className="mt-3 bg-surface-container-high rounded-xl p-3.5 border border-outline-variant">
                <p className="text-[11px] font-medium text-text-muted mb-1">
                  {t("matchDetail.tournamentEvent")}
                </p>
                <p className="font-semibold text-sm text-text-primary">{getMatchEventName(match)}</p>
              </div>
            )}
          </div>
        )}

        {/* TAB: STATISTICS (PRO) */}
        {activeDetailTab === "stats" && (() => {
          const isStatsOwnerPro =
            match?.organizer?.subscription_tier === "pro" ||
            match?.umpire?.subscription_tier === "pro";
          const hasProStatRecords = Boolean(
            match?.scores?.tennis?.detailed_stats ||
              match?.scores?.tennis?.stats ||
              match?.scores?.volleyball?.current_set_rallies?.some((r: any) => r?.stat_tag || r?.tag) ||
              match?.scores?.sets?.some((s: any) =>
                Array.isArray(s?.rallies_history) && s.rallies_history.some((r: any) => r?.stat_tag || r?.tag)
              ) ||
              matchEvents.some((e: any) => e?.event_data?.type === "stat_tag")
          );
          const canViewStats =
            isStatsOwnerPro ||
            (canManageOfficial && subscriptionTier === "pro") ||
            hasProStatRecords;

          if (!canViewStats) {
            return (
              <div className="w-full bg-surface-container rounded-2xl p-6 border border-outline-variant text-center">
                <span className="material-symbols-outlined text-text-muted text-2xl mb-2">lock</span>
                <h3 className="font-semibold text-sm text-text-primary mb-1">
                  {t("matchStats.proOnlyTitle")}
                </h3>
                <p className="text-xs text-text-muted max-w-md mx-auto">
                  {t("matchStats.proOnlyDesc")}
                </p>
                {canManageOfficial && (
                  <button
                    type="button"
                    onClick={() => setIsUpgradeModalOpen(true)}
                    className="mt-4 px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    PRO
                  </button>
                )}
              </div>
            );
          }

          const stats = computeMatchStats(match, matchEvents);
          const playerStats = computePlayerStats(match, matchEvents);
          const showAssists = playerStats.some((p) => p.assists > 0);
          const showCards = playerStats.some((p) => p.yellowCards > 0 || p.redCards > 0);
          const isGoalSport = isGoalBasedSport(match.sport_type);
          const scoreColLabel = isGoalSport
            ? t("matchStats.goals")
            : t("matchStats.playerPts");
          const playerColLabel =
            locale === "pt" ? "Jogador" : locale === "es" ? "Jugador" : "Player";
          if (!stats.hasData && playerStats.length === 0) {
            return (
              <div className="w-full bg-surface-container rounded-2xl p-6 border border-outline-variant text-center text-xs text-text-muted">
                {t("matchStats.noData")}
              </div>
            );
          }

          return (
            <div className="w-full space-y-4">
              {stats.hasData && (
                <div className="w-full bg-surface-container rounded-2xl p-5 border border-outline-variant">
                  <div className="flex items-center justify-between text-[13px] font-semibold text-text-primary mb-4 pb-3 border-b border-outline-variant">
                    <span className="truncate max-w-[40%]">{formatTeamOrPlayerName(match.participants?.[0]?.name) || "Home"}</span>
                    <span className="text-[11px] font-medium text-text-muted">{t("matchDetail.statsTab")}</span>
                    <span className="truncate max-w-[40%] text-right">{formatTeamOrPlayerName(match.participants?.[1]?.name) || "Away"}</span>
                  </div>
                  <div className="space-y-4">
                    {stats.rows.map((row) => {
                      const total = row.homeNum + row.awayNum;
                      const homePct = total > 0 ? Math.round((row.homeNum / total) * 100) : 0;
                      const awayPct = total > 0 ? 100 - homePct : 0;
                      const homeLeads = row.homeNum > row.awayNum;
                      const awayLeads = row.awayNum > row.homeNum;
                      return (
                        <div key={row.key} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={`tabular-nums w-12 ${
                                homeLeads
                                  ? "font-semibold text-text-primary"
                                  : "font-medium text-text-secondary"
                              }`}
                            >
                              {row.home}
                            </span>
                            <span className="text-text-muted text-[11px] text-center flex-1">
                              {t(`matchStats.${row.labelKey}` as any)}
                            </span>
                            <span
                              className={`tabular-nums w-12 text-right ${
                                awayLeads
                                  ? "font-semibold text-text-primary"
                                  : "font-medium text-text-secondary"
                              }`}
                            >
                              {row.away}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden flex gap-0.5">
                            <div
                              className={`h-full transition-[width] duration-200 ${
                                homeLeads ? "bg-text-primary" : "bg-text-muted/40"
                              }`}
                              style={{ width: `${homePct}%` }}
                            />
                            <div
                              className={`h-full transition-[width] duration-200 ${
                                awayLeads ? "bg-text-primary" : "bg-text-muted/40"
                              }`}
                              style={{ width: `${awayPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {playerStats.length > 0 && (
                <div className="w-full bg-surface-container rounded-2xl p-5 border border-outline-variant">
                  <h3 className="text-[13px] font-semibold text-text-primary mb-3">
                    {t("matchStats.playerStatsTitle")}
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-text-muted text-[11px] border-b border-outline-variant">
                          <th className="text-left pb-2 font-medium">{playerColLabel}</th>
                          <th className="text-right pb-2 font-medium">{scoreColLabel}</th>
                          {showAssists && (
                            <th className="text-right pb-2 font-medium">{t("matchStats.playerAst")}</th>
                          )}
                          {showCards && (
                            <th className="text-right pb-2 font-medium">{t("matchStats.playerCards")}</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60">
                        {playerStats.map((p) => (
                          <tr key={`${p.side}-${p.name}`}>
                            <td className="py-2.5 pr-3">
                              <span className="text-text-primary font-medium">{p.name}</span>
                              <span className="ml-2 text-[11px] text-text-muted">
                                {formatTeamOrPlayerName(match.participants?.[p.side === "home" ? 0 : 1]?.name) || p.side}
                              </span>
                            </td>
                            <td className="py-2.5 text-right font-semibold tabular-nums text-text-primary">
                              {p.points}
                            </td>
                            {showAssists && (
                              <td className="py-2.5 text-right tabular-nums text-text-secondary">
                                {p.assists}
                              </td>
                            )}
                            {showCards && (
                              <td className="py-2.5 text-right tabular-nums text-text-secondary">
                                {p.yellowCards}/{p.redCards}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB 3: MATCH OFFICIAL */}
        {activeDetailTab === "official" && (
          <div className="w-full bg-surface-container rounded-2xl p-6 border border-outline-variant">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-text-muted text-[18px]">gavel</span>
                <h3 className="font-semibold text-sm text-text-primary">{t("match.matchOfficial")}</h3>
              </div>
              {canManageOfficial && !isChangingUmpire && (
                <button
                  type="button"
                  onClick={() => {
                    if (subscriptionTier !== "pro") {
                      setIsUpgradeModalOpen(true);
                      return;
                    }
                    setIsChangingUmpire(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary border border-outline-variant text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {subscriptionTier === "pro" ? "swap_horiz" : "lock"}
                  </span>
                  <span>{t("match.changeReferee")}</span>
                  {subscriptionTier !== "pro" && (
                    <span className="text-[10px] font-mono text-text-muted">· PRO</span>
                  )}
                </button>
              )}
            </div>

            {/* Current Umpire Card */}
            {match.umpire ? (
              <div className="bg-surface-container-high rounded-xl p-3.5 border border-outline-variant flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-text-secondary text-[18px]">person</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-text-primary truncate">
                    {match.umpire.display_name || match.umpire.username || "Official"}
                  </p>
                  <p className="text-[11px] font-medium text-text-muted">
                    {match.umpire.username ? `@${match.umpire.username} · ` : ""}
                    {t("match.officialUmpire")}
                    {currentUser?.id === match.umpire.id && ` (${t("matchDetail.you")})`}
                  </p>
                </div>
                <span className="material-symbols-outlined text-text-secondary text-[18px]" aria-hidden>check_circle</span>
              </div>
            ) : (
              <div className="bg-surface-container-high rounded-xl p-5 text-center border border-outline-variant">
                <p className="text-xs font-medium text-text-muted mb-2">
                  {t("match.noUmpireAssigned")}
                </p>
                {canManageOfficial && !isChangingUmpire && (
                  <button
                    type="button"
                    onClick={() => setIsChangingUmpire(true)}
                    className="mt-2 px-3.5 py-1.5 rounded-lg bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">person_add</span>
                    {t("match.appointOtherReferee")}
                  </button>
                )}
              </div>
            )}

            {/* CHANGE / APPOINT REFEREE PANEL */}
            {(isChangingUmpire || (!match.umpire && canManageOfficial)) && (
              <div className="mt-4 p-4 rounded-xl bg-surface-container-high border border-outline-variant space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-text-secondary">
                    {t("match.appointOtherRefereeUpper")}
                  </span>
                  {match.umpire && (
                    <button
                      type="button"
                      onClick={() => setIsChangingUmpire(false)}
                      className="text-xs text-text-muted hover:text-text-primary font-medium cursor-pointer"
                    >
                      {t("matchDetail.cancel")}
                    </button>
                  )}
                </div>

                {/* Quick Action: Assign Myself as Referee */}
                {currentUser && match.umpire_id !== currentUser.id && (
                  <button
                    type="button"
                    onClick={() =>
                      appointUmpire({
                        id: currentUser.id,
                        username: currentUser.user_metadata?.username || currentUser.email?.split("@")[0] || "Me",
                      })
                    }
                    className="w-full py-2 px-3.5 rounded-lg bg-surface-container hover:bg-surface-container-highest border border-outline-variant text-text-primary text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">how_to_reg</span>
                    {t("match.assignMyselfAsReferee")}
                  </button>
                )}

                {/* Search Umpires Input */}
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-[16px]">
                    person_search
                  </span>
                  <input
                    type="text"
                    placeholder={t("match.searchUmpirePlaceholder")}
                    className="w-full pl-9 pr-8 py-2 bg-surface-container rounded-lg text-xs text-text-primary placeholder:text-text-muted outline-none border border-outline-variant focus:border-outline-focus transition-colors"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                  {isSearching && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <div className="w-3 h-3 border-2 border-text-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}

                  {searchResults.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-surface-container rounded-xl shadow-xl border border-outline-variant z-50 overflow-hidden divide-y divide-outline-variant">
                      {searchResults.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => appointUmpire(u)}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-surface-container-high transition-colors flex items-center justify-between cursor-pointer"
                        >
                          <div className="flex flex-col">
                            <span className="font-medium text-xs text-text-primary">
                              {u.display_name || (u.username ? `@${u.username}` : "No Name")}
                            </span>
                            {u.display_name &&
                              u.username &&
                              u.display_name.toLowerCase() !== u.username.toLowerCase() && (
                                <span className="text-[11px] text-text-muted truncate">
                                  @{u.username}
                                </span>
                              )}
                          </div>
                          <span className="text-xs font-medium text-text-primary">
                            Select
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Unassign Option */}
                {match.umpire && (
                  <div className="pt-2 border-t border-outline-variant flex justify-end">
                    <button
                      type="button"
                      onClick={() => appointUmpire(null)}
                      className="text-xs text-rose-400 hover:text-rose-300 font-medium flex items-center gap-1.5 cursor-pointer py-1"
                    >
                      <span className="material-symbols-outlined text-[15px]">person_remove</span>
                      {t("match.unassignUmpire")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <RuleModal
        roundNum={match.round_number || 1}
        initialRules={rules}
        isOpen={isRuleModalOpen}
        onClose={() => setIsRuleModalOpen(false)}
        onSave={handleSaveRules}
        sportType={match.sport_type}
        initialCourt={match.court}
        initialCity={match.location_city}
        initialCountry={match.location_country}
        canEditEventName={!match.tournament_id}
        canEditLocation={!match.tournament_id}
      />

      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDeleteMatch}
        title={t("match.deleteMatch")}
        message={t("match.deleteMatchConfirm")}
        confirmText={t("match.deleteMatch")}
        isDanger={true}
      />

      <StreamOverlayModal
        isOpen={isStreamModalOpen}
        onClose={() => setIsStreamModalOpen(false)}
        matchId={matchIdStr}
      />

      <UpgradeModal
        isOpen={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        isAlreadyPro={subscriptionTier === "pro"}
        source="stream_overlay"
      />

      <ShareQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        url={typeof window !== "undefined" ? window.location.href : `https://skorbrd.com/match/${matchIdStr}`}
        title={formatVersusTitle(
          `${match?.participants?.[0]?.name || "Team 1"} vs ${match?.participants?.[1]?.name || "Team 2"}`
        )}
        onNativeShare={handleShare}
      />

      <ReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        entityType="match"
        entityId={matchIdStr}
        entityLabel={`${match?.participants?.[0]?.name || "Team 1"} vs ${match?.participants?.[1]?.name || "Team 2"}`}
      />

      <RosterModal
        isOpen={isRosterModalOpen}
        onClose={() => setIsRosterModalOpen(false)}
        matchId={matchIdStr}
        teamNames={[
          match?.participants?.[0]?.name || "Team 1",
          match?.participants?.[1]?.name || "Team 2",
        ]}
        initialRosters={[
          (match?.participants?.[0]?.players as RosterPlayer[]) || [],
          (match?.participants?.[1]?.players as RosterPlayer[]) || [],
        ]}
        onSaved={(teamIndex, players) => {
          setMatch((prev: any) => {
            if (!prev?.participants) return prev;
            const nextParticipants = prev.participants.map((p: any, idx: number) =>
              idx === teamIndex ? { ...p, players } : p
            );
            return { ...prev, participants: nextParticipants };
          });
        }}
      />

      <EventAttributionModal
        isOpen={Boolean(editingGoalEvent)}
        onClose={() => setEditingGoalEvent(null)}
        matchId={matchIdStr}
        sportType={match?.sport_type}
        event={editingGoalEvent}
        teamName={
          editingGoalEvent
            ? formatTeamOrPlayerName(
                match?.participants?.[editingGoalEvent.side === "home" ? 0 : 1]?.name
              ) || (editingGoalEvent.side === "home" ? "Team 1" : "Team 2")
            : ""
        }
        players={
          editingGoalEvent
            ? getEligibleScorerPlayers(
                (match?.participants?.[editingGoalEvent.side === "home" ? 0 : 1]?.players as RosterPlayer[]) || [],
                extractEnteredSubNames(matchEvents, editingGoalEvent.side)
              )
            : []
        }
        onSaved={(eventId, attribution) => {
          setMatchEvents((prev) =>
            prev.map((ev) =>
              ev.id === eventId
                ? { ...ev, event_data: { ...(ev.event_data || {}), ...attribution } }
                : ev
            )
          );
        }}
      />

      {isWalkoverModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !submittingWalkover && setIsWalkoverModalOpen(false)}
        >
          <div
            className="relative w-full max-w-sm bg-surface-container border border-outline-variant rounded-2xl p-6 shadow-2xl text-text-primary"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-text-primary mb-1">
              {t("matchDetail.walkoverTitle")}
            </h3>
            <p className="text-xs text-text-muted mb-4">
              {t("matchDetail.walkoverSelectWinner")}
            </p>
            <div className="space-y-2 mb-5">
              {[0, 1].map((idx) => (
                <label
                  key={idx}
                  className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs cursor-pointer ${
                    walkoverWinnerIdx === idx
                      ? "bg-surface-container-high border-outline text-text-primary font-semibold"
                      : "bg-surface-container-low border-outline-variant text-text-secondary"
                  }`}
                >
                  <input
                    type="radio"
                    name="walkover-winner"
                    checked={walkoverWinnerIdx === idx}
                    onChange={() => setWalkoverWinnerIdx(idx as 0 | 1)}
                  />
                  <span className="truncate">
                    {formatTeamOrPlayerName(match.participants?.[idx]?.name) || `Team ${idx + 1}`}
                  </span>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsWalkoverModalOpen(false)}
                disabled={submittingWalkover}
                className="flex-1 py-2.5 rounded-xl bg-surface-container-high text-xs font-medium text-text-secondary border border-outline-variant cursor-pointer"
              >
                {t("matchDetail.cancel")}
              </button>
              <button
                type="button"
                onClick={handleAwardWalkover}
                disabled={submittingWalkover}
                className="flex-1 py-2.5 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {submittingWalkover
                  ? "..."
                  : t("matchDetail.confirmWalkover")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
