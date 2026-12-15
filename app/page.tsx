"use client";

import { Suspense, useCallback, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { countSetsWon, extractSetsData } from "@/lib/scoring/sets";
import { formatTeamOrPlayerName } from "@/lib/utils/formatName";
import MatchCard from "@/components/MatchCard";
import { MatchListSkeleton } from "@/components/Skeleton";
import SportIcon from "@/components/SportIcon";
import MatchListItem from "@/components/MatchListItem";
import GroupedMatchList from "@/components/GroupedMatchList";
import DataTable from "@/components/DataTable";
import { getMatchColumns, getTournamentColumns } from "@/components/entityTableColumns";
import { FollowButton } from "@/components/FollowButton";
import Pagination from "@/components/Pagination";
import SelectField from "@/components/SelectField";
import CalendarPopover from "@/components/CalendarPopover";
import MatchAtmosphereBackground from "@/components/match/MatchAtmosphereBackground";
import { useFollow } from "@/lib/hooks/useFollow";
import { useTranslation, getSportTranslation } from "@/lib/i18n";
import { SUPPORTED_SPORTS } from "@/lib/sports";
import {
  buildDateStripDays,
  findAdjacentActiveDays,
  findAdjacentDaysInList,
  findNearestActiveDay,
  findNearestDayInList,
  formatReadableDay,
  formatShortDay,
  formatStripDayMonth,
  formatStripWeekday,
  getActiveDaySet,
  getDayUtcBounds,
  getLocalDayKey,
  matchBelongsToDay,
  shiftDayKey,
  sortDailyMatches,
} from "@/lib/matchDayFilter";
import { validatePassword } from "@/lib/auth/passwordValidation";
import { GuestLandingHero } from "@/components/landing/GuestLandingHero";
import { TechnicalCapabilitiesSection } from "@/components/landing/TechnicalCapabilitiesSection";

const MATCHES_PER_PAGE = 12;
const TOURNAMENTS_PER_PAGE = 9;
const GUEST_PREVIEW_LIMIT = 6;

function HomeGuestFallback() {
  return (
    <div className="relative min-h-screen bg-transparent text-on-surface">
      <div className="relative z-10 w-full py-4 sm:py-6 px-3 sm:px-8 max-w-7xl mx-auto">
        <GuestLandingHero onGetStarted={() => {}} onExploreLive={() => {}} />
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<HomeGuestFallback />}>
      <HomeContent />
    </Suspense>
  );
}

function HomeContent() {
  const { user, supabase } = useAuth();
  const { t, locale } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const followHook = useFollow();

  // Authentication Modal State
  const [authModal, setAuthModal] = useState<"login" | "signup" | "forgot" | null>(null);
  const [forgotEmailSent, setForgotEmailSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Content Data State
  const [matches, setMatches] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Tabs & Views (Defaults: matches active, list view)
  const [activeTab, setActiveTab] = useState<"matches" | "tournaments" | "following">("matches");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [followingFilter, setFollowingFilter] = useState<"all" | "matches" | "tournaments">("all");

  // Filters & Search State
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateSort, setDateSort] = useState<"desc" | "asc">("desc");
  const todayKey = useMemo(() => getLocalDayKey(), []);
  const clientTz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    []
  );
  const [selectedDay, setSelectedDay] = useState<string>(() => getLocalDayKey());
  const [stripAnchorDay, setStripAnchorDay] = useState<string>(() => getLocalDayKey());
  const [hasManuallyPickedDay, setHasManuallyPickedDay] = useState<boolean>(false);
  const [autoFallbackDay, setAutoFallbackDay] = useState<string | null>(null);
  const [serverActiveDays, setServerActiveDays] = useState<string[] | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Auth modal query sync
  const closeAuthModal = useCallback(() => {
    setAuthModal(null);
    setForgotEmailSent(false);
    setMfaFactorId(null);
    setMfaCode("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("auth");
    router.replace(
      window.location.pathname + (params.toString() ? "?" + params.toString() : ""),
      { scroll: false }
    );
  }, [searchParams, router]);

  useEffect(() => {
    const auth = searchParams.get("auth");
    if (auth === "login") setAuthModal("login");
    else if (auth === "signup") setAuthModal("signup");
    else if (auth === "forgot") setAuthModal("forgot");
    else setAuthModal(null);

    const tab = searchParams.get("tab");
    if (tab === "matches" || tab === "tournaments" || tab === "following") {
      setActiveTab(tab);
    }
  }, [searchParams]);

  // Load tournaments on mount
  const fetchTournaments = useCallback(async () => {
    try {
      const tournamentsRes = await supabase
        .from("tournaments")
        .select("*, organizer:users!organizer_id(username)")
        .order("created_at", { ascending: false })
        .limit(100);
      if (tournamentsRes.data) setTournaments(tournamentsRes.data);
    } catch (err) {
      console.error("Error fetching tournaments:", err);
    }
  }, [supabase]);

  // Load active days from server RPC (respecting sport & status filters)
  const fetchActiveDays = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc("get_active_match_days", {
        p_tz: clientTz,
        p_sport: sportFilter,
        p_status: statusFilter,
      });
      if (!error && Array.isArray(data)) {
        setServerActiveDays(
          data
            .map((row: { day_key?: string }) => row.day_key)
            .filter((k): k is string => Boolean(k))
            .sort()
        );
        return;
      }
    } catch {
      // Fallback to client-derived active days if RPC is unavailable
    }
    setServerActiveDays(null);
  }, [supabase, clientTz, sportFilter, statusFilter]);

  const isSearchingMatches = searchQuery.trim().length > 0;

  // Load matches for the selected day (or wider window during text search)
  const fetchMatchesForView = useCallback(async () => {
    try {
      setLoading(true);
      let query = supabase
        .from("matches")
        .select("*, tournaments(name, location_city, location_country), organizer:users!organizer_id(username)");

      if (!isSearchingMatches) {
        const { startIso, endIso } = getDayUtcBounds(selectedDay);
        query = query.gte("effective_at", startIso).lt("effective_at", endIso);
      }

      const matchesRes = await query
        .order("effective_at", { ascending: false })
        .limit(200);

      if (!matchesRes.error && matchesRes.data) {
        setMatches(matchesRes.data);
      } else {
        // Fallback if effective_at column is not yet migrated
        const fallbackRes = await supabase
          .from("matches")
          .select("*, tournaments(name), organizer:users!organizer_id(username)")
          .order("created_at", { ascending: false })
          .limit(100);
        if (fallbackRes.data) setMatches(fallbackRes.data);
      }
    } catch (err) {
      console.error("Error fetching home matches:", err);
    } finally {
      setLoading(false);
    }
  }, [supabase, selectedDay, todayKey, isSearchingMatches]);

  useEffect(() => {
    fetchTournaments();
  }, [fetchTournaments]);

  useEffect(() => {
    fetchActiveDays();
  }, [fetchActiveDays]);

  useEffect(() => {
    fetchMatchesForView();
  }, [fetchMatchesForView]);

  // Keep existing fetchData alias for realtime/handlers if referenced
  const fetchData = useCallback(async () => {
    await Promise.all([fetchTournaments(), fetchActiveDays(), fetchMatchesForView()]);
  }, [fetchTournaments, fetchActiveDays, fetchMatchesForView]);

  // Handle Tab Switch
  const handleTabChange = (tab: "matches" | "tournaments" | "following") => {
    setActiveTab(tab);
    setCurrentPage(1);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(
      window.location.pathname + (params.toString() ? "?" + params.toString() : ""),
      { scroll: false }
    );
  };

  // Smart C-Hybrid fallback: if Today has 0 matches on initial load, snap to nearest active day
  useEffect(() => {
    if (hasManuallyPickedDay) return;
    if (serverActiveDays !== null) {
      if (serverActiveDays.length === 0) return;
      if (serverActiveDays.includes(todayKey)) {
        setSelectedDay(todayKey);
        setStripAnchorDay(todayKey);
        setAutoFallbackDay(null);
        return;
      }
      const nearest = findNearestDayInList(serverActiveDays, todayKey);
      if (nearest && nearest !== todayKey) {
        setSelectedDay(nearest);
        setStripAnchorDay(nearest);
        setAutoFallbackDay(nearest);
      }
      return;
    }

    if (loading || matches.length === 0) return;
    const hasToday = matches.some((m) => matchBelongsToDay(m, todayKey, todayKey));
    if (hasToday) {
      setSelectedDay(todayKey);
      setStripAnchorDay(todayKey);
      setAutoFallbackDay(null);
      return;
    }
    const nearest = findNearestActiveDay(matches, todayKey);
    if (nearest && nearest !== todayKey) {
      setSelectedDay(nearest);
      setStripAnchorDay(nearest);
      setAutoFallbackDay(nearest);
    }
  }, [loading, hasManuallyPickedDay, matches, serverActiveDays, todayKey]);

  const handleSelectDay = useCallback((dayKey: string) => {
    setSelectedDay(dayKey);
    setStripAnchorDay(dayKey);
    setHasManuallyPickedDay(true);
    setAutoFallbackDay(null);
    setCurrentPage(1);
  }, []);

  const clearFilters = () => {
    setSearchQuery("");
    setSportFilter("all");
    setStatusFilter("all");
    setDateSort("desc");
    setSelectedDay(todayKey);
    setStripAnchorDay(todayKey);
    setHasManuallyPickedDay(false);
    setAutoFallbackDay(null);
    setCurrentPage(1);
  };

  // Auth form submissions
  const handleOAuthSignIn = async (provider: "google" | "apple") => {
    setIsSubmitting(true);
    try {
      const nextParam = searchParams.get("next");
      const safeNext =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") && !nextParam.startsWith("/\\")
          ? `?next=${encodeURIComponent(nextParam)}`
          : "";
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback${safeNext}`,
        },
      });
      if (error) {
        toast.error(error.message);
        setIsSubmitting(false);
      }
    } catch (err: any) {
      toast.error(err?.message || t("auth.errorOccurred"));
      setIsSubmitting(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      if (authModal === "forgot") {
        if (!email.trim()) {
          toast.error(t("auth.fillAllFields"));
          setIsSubmitting(false);
          return;
        }

        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });

        if (error) {
          toast.error(error.message);
          setIsSubmitting(false);
          return;
        }

        setForgotEmailSent(true);
        toast.success(t("auth.resetEmailSentMessage"));
        setIsSubmitting(false);
        return;
      } else if (authModal === "signup") {
        if (!username.trim()) {
          toast.error(t("auth.usernameRequired"));
          setIsSubmitting(false);
          return;
        }

        const passwordValidation = validatePassword(password);
        if (!passwordValidation.isValid) {
          toast.error(t("auth.passwordRequirements"));
          setIsSubmitting(false);
          return;
        }

        if (password !== confirmPassword) {
          toast.error(t("auth.passwordsDoNotMatch"));
          setIsSubmitting(false);
          return;
        }

        const { data: existingUser } = await supabase
          .from("users")
          .select("id")
          .ilike("username", username.trim())
          .maybeSingle();

        if (existingUser) {
          toast.error(t("auth.usernameTaken"));
          setIsSubmitting(false);
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: username.trim(),
              locale: locale === "pt" ? "pt" : "en",
            },
          },
        });

        if (error) {
          toast.error(error.message);
          setIsSubmitting(false);
          return;
        }

        if (data?.user && (!data.user.identities || data.user.identities.length === 0)) {
          toast.error(t("auth.userAlreadyRegistered"));
          setIsSubmitting(false);
          return;
        }

        const next = searchParams.get("next");
        const safeNext = (() => {
          if (!next) return null;
          try {
            const parsed = new URL(next, window.location.origin);
            if (
              parsed.origin === window.location.origin &&
              parsed.pathname.startsWith("/") &&
              !next.startsWith("/\\") &&
              !next.startsWith("\\")
            ) {
              return parsed.pathname + parsed.search + parsed.hash;
            }
          } catch {
            // Malformed URL, skip redirect
          }
          return null;
        })();

        toast.success(t("auth.accountCreatedToast"));
        if (data?.session && safeNext) {
          router.push(safeNext);
        } else {
          closeAuthModal();
        }
      } else {
        if (mfaFactorId) {
          const { error: mfaError } = await supabase.auth.mfa.challengeAndVerify({
            factorId: mfaFactorId,
            code: mfaCode.trim(),
          });

          if (mfaError) {
            toast.error(mfaError.message);
            setIsSubmitting(false);
            return;
          }
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email,
            password,
          });

          if (error) {
            toast.error(error.message);
            setIsSubmitting(false);
            return;
          }

          const aalRes = await supabase.auth.mfa?.getAuthenticatorAssuranceLevel?.();
          if (
            aalRes?.data?.nextLevel === "aal2" &&
            aalRes.data.currentLevel !== "aal2"
          ) {
            const { data: factorsData } = await supabase.auth.mfa.listFactors();
            const totpFactor = factorsData?.totp?.find((f) => f.status === "verified");
            if (totpFactor) {
              setMfaFactorId(totpFactor.id);
              setMfaCode("");
              setIsSubmitting(false);
              return;
            }
          }
        }

        const next = searchParams.get("next");
        let safeNext: string | null = null;
        if (next) {
          try {
            const parsed = new URL(next, window.location.origin);
            if (
              parsed.origin === window.location.origin &&
              parsed.pathname.startsWith("/") &&
              !next.startsWith("/\\") &&
              !next.startsWith("\\")
            ) {
              safeNext = parsed.pathname + parsed.search + parsed.hash;
            }
          } catch {
            // Malformed URL, skip redirect
          }
        }

        toast.success(t("auth.welcomeBackToast"));
        if (safeNext) {
          router.push(safeNext);
        } else {
          closeAuthModal();
        }
      }
    } catch (err: any) {
      toast.error(err.message || "Authentication failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter & Search Matches (without day filter, used for search + adjacent active day lookup)
  const baseFilteredMatches = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return matches
      .filter((m) => {
        // Sport filter
        if (sportFilter !== "all") {
          if (sportFilter === "Beach Volleyball") {
            if (m.sport_type !== "Beach Volleyball" && m.sport_type !== "beach_volleyball") {
              return false;
            }
          } else if (m.sport_type !== sportFilter) {
            return false;
          }
        }

        // Status filter
        if (statusFilter !== "all") {
          if (statusFilter === "scheduled") {
            if (m.status !== "scheduled" && m.status !== "pending") return false;
          } else if (m.status !== statusFilter) {
            return false;
          }
        }

        // Text search (participants, tournament, court, sport, organizer)
        if (query) {
          const userQuery = query.startsWith("@") ? query.slice(1) : query;
          const p1 = (m.participants?.[0]?.name || "").toLowerCase();
          const p2 = (m.participants?.[1]?.name || "").toLowerCase();
          const tName = (m.tournaments?.name || "").toLowerCase();
          const court = (m.court || "").toLowerCase();
          const sport = (m.sport_type || "").toLowerCase();
          const organizer = (m.organizer?.username || "").toLowerCase();
          const city = (m.location_city || m.tournaments?.location_city || "").toLowerCase();
          const country = (m.location_country || m.tournaments?.location_country || "").toLowerCase();
          if (
            !p1.includes(query) &&
            !p2.includes(query) &&
            !tName.includes(query) &&
            !court.includes(query) &&
            !sport.includes(query) &&
            !city.includes(query) &&
            !country.includes(query) &&
            !(userQuery && organizer.includes(userQuery))
          ) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(a.scheduled_at || a.created_at).getTime();
        const dateB = new Date(b.scheduled_at || b.created_at).getTime();
        return dateSort === "desc" ? dateB - dateA : dateA - dateB;
      });
  }, [matches, sportFilter, statusFilter, searchQuery, dateSort]);

  const filteredMatches = useMemo(() => {
    if (isSearchingMatches) return baseFilteredMatches;
    const dayMatches = baseFilteredMatches.filter((m) =>
      matchBelongsToDay(m, selectedDay, todayKey)
    );
    return sortDailyMatches(dayMatches);
  }, [baseFilteredMatches, isSearchingMatches, selectedDay, todayKey]);

  const adjacentActiveDays = useMemo(() => {
    if (serverActiveDays !== null && !isSearchingMatches) {
      return findAdjacentDaysInList(serverActiveDays, selectedDay);
    }
    return findAdjacentActiveDays(baseFilteredMatches, selectedDay, todayKey);
  }, [serverActiveDays, isSearchingMatches, selectedDay, baseFilteredMatches, todayKey]);

  const activeDaySet = useMemo(() => {
    if (serverActiveDays !== null && !isSearchingMatches) {
      return new Set(serverActiveDays);
    }
    return getActiveDaySet(baseFilteredMatches, todayKey);
  }, [serverActiveDays, isSearchingMatches, baseFilteredMatches, todayKey]);

  const desktopStripDays = useMemo(
    () => buildDateStripDays(stripAnchorDay, 7, todayKey),
    [stripAnchorDay, todayKey]
  );

  const mobileStripDays = useMemo(
    () => buildDateStripDays(stripAnchorDay, 5, todayKey),
    [stripAnchorDay, todayKey]
  );

  const sportOptions = useMemo(
    () => [
      { value: "all", label: t("sports.all") },
      ...SUPPORTED_SPORTS.map((s) => ({
        value: s.value,
        label: t(`sports.${s.i18nKey}`) || s.value,
      })),
    ],
    [t]
  );

  // Filter & Search Tournaments
  const filteredTournaments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return tournaments
      .filter((t) => {
        // Sport filter
        if (sportFilter !== "all") {
          if (sportFilter === "Beach Volleyball") {
            if (t.sport_type !== "Beach Volleyball" && t.sport_type !== "beach_volleyball") {
              return false;
            }
          } else if (t.sport_type !== sportFilter) {
            return false;
          }
        }

        // Status filter
        if (statusFilter !== "all") {
          if (statusFilter === "scheduled") {
            if (t.status !== "scheduled" && t.status !== "pending") return false;
          } else if (t.status !== statusFilter) {
            return false;
          }
        }

        // Text search (name, sport, organizer)
        if (query) {
          const userQuery = query.startsWith("@") ? query.slice(1) : query;
          const name = (t.name || "").toLowerCase();
          const sport = (t.sport_type || "").toLowerCase();
          const organizer = (t.organizer?.username || "").toLowerCase();
          const city = (t.location_city || "").toLowerCase();
          const country = (t.location_country || "").toLowerCase();
          if (
            !name.includes(query) &&
            !sport.includes(query) &&
            !city.includes(query) &&
            !country.includes(query) &&
            !(userQuery && organizer.includes(userQuery))
          ) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(a.start_date || a.created_at).getTime();
        const dateB = new Date(b.start_date || b.created_at).getTime();
        return dateSort === "desc" ? dateB - dateA : dateA - dateB;
      });
  }, [tournaments, sportFilter, statusFilter, searchQuery, dateSort]);

  // Followed Items
  const followedMatches = useMemo(() => {
    return filteredMatches.filter(
      (m) =>
        followHook.followedMatchIds.has(m.id) ||
        (Boolean(m.organizer_id) && Boolean(followHook.followedUserIds?.has(m.organizer_id)))
    );
  }, [filteredMatches, followHook.followedMatchIds, followHook.followedUserIds]);

  const followedTournaments = useMemo(() => {
    return filteredTournaments.filter((t) => followHook.followedTournamentIds.has(t.id));
  }, [filteredTournaments, followHook.followedTournamentIds]);

  // Matching Organizers for Search Popover
  const matchingOrganizers = useMemo(() => {
    const raw = searchQuery.trim().toLowerCase();
    const q = raw.startsWith("@") ? raw.slice(1) : raw;
    if (q.length < 2) return [];

    const byUsername = new Map<
      string,
      { username: string; matches: number; tournaments: number }
    >();

    for (const m of matches) {
      const uname = m.organizer?.username;
      if (!uname || !uname.toLowerCase().includes(q)) continue;
      const entry = byUsername.get(uname) || { username: uname, matches: 0, tournaments: 0 };
      entry.matches += 1;
      byUsername.set(uname, entry);
    }

    for (const tourn of tournaments) {
      const uname = tourn.organizer?.username;
      if (!uname || !uname.toLowerCase().includes(q)) continue;
      const entry = byUsername.get(uname) || { username: uname, matches: 0, tournaments: 0 };
      entry.tournaments += 1;
      byUsername.set(uname, entry);
    }

    return Array.from(byUsername.values()).slice(0, 3);
  }, [matches, tournaments, searchQuery]);

  const matchingQuickTournaments = useMemo(() => {
    if (activeTab === "tournaments") return [];
    const q = searchQuery.trim().toLowerCase();
    const userQ = q.startsWith("@") ? q.slice(1) : q;
    if (userQ.length < 2) return [];

    return tournaments
      .filter((tItem) => {
        const name = (tItem.name || "").toLowerCase();
        const sport = (tItem.sport_type || "").toLowerCase();
        const org = (tItem.organizer?.username || "").toLowerCase();
        return name.includes(q) || sport.includes(q) || (userQ && org.includes(userQ));
      })
      .slice(0, 3);
  }, [activeTab, tournaments, searchQuery]);

  const matchingQuickMatches = useMemo(() => {
    if (activeTab === "matches") return [];
    const q = searchQuery.trim().toLowerCase();
    const userQ = q.startsWith("@") ? q.slice(1) : q;
    if (userQ.length < 2) return [];

    return matches
      .filter((m) => {
        const p1 = (m.participants?.[0]?.name || "").toLowerCase();
        const p2 = (m.participants?.[1]?.name || "").toLowerCase();
        const tName = (m.tournaments?.name || "").toLowerCase();
        const sport = (m.sport_type || "").toLowerCase();
        const org = (m.organizer?.username || "").toLowerCase();
        return (
          p1.includes(q) ||
          p2.includes(q) ||
          tName.includes(q) ||
          sport.includes(q) ||
          (userQ && org.includes(userQ))
        );
      })
      .slice(0, 3);
  }, [activeTab, matches, searchQuery]);

  const hasQuickJumpResults =
    matchingOrganizers.length > 0 ||
    matchingQuickTournaments.length > 0 ||
    matchingQuickMatches.length > 0;

  // Pagination Calculations
  const isMatchesTab = activeTab === "matches";
  const isTournamentsTab = activeTab === "tournaments";
  const isFollowingTab = activeTab === "following";

  const totalMatchesCount = matches.length;
  const totalTournamentsCount = tournaments.length;
  const totalFollowedCount =
    Math.max(followHook.followedMatchIds.size, followedMatches.length) +
    Math.max(followHook.followedTournamentIds.size, followedTournaments.length);

  const currentItemsTotal = isMatchesTab
    ? filteredMatches.length
    : isTournamentsTab
    ? filteredTournaments.length
    : followingFilter === "matches"
    ? followedMatches.length
    : followingFilter === "tournaments"
    ? followedTournaments.length
    : followedMatches.length + followedTournaments.length;

  const itemsPerPage = isTournamentsTab ? TOURNAMENTS_PER_PAGE : MATCHES_PER_PAGE;
  const totalPages = Math.max(1, Math.ceil(currentItemsTotal / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);

  // Sync counts to TopNavBar
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("scoreboard:counts", {
        detail: {
          matches: totalMatchesCount,
          tournaments: totalTournamentsCount,
          following: totalFollowedCount,
        },
      })
    );
  }, [totalMatchesCount, totalTournamentsCount, totalFollowedCount]);

  const paginatedMatches = useMemo(() => {
    if (!user) {
      // Guest landing: prioritize live/ongoing matches, max 1 match per tournament, up to 6 total.
      const prioritized = [...filteredMatches].sort((a, b) => {
        const rank = (s?: string) => (s === "ongoing" ? 0 : s === "scheduled" || s === "pending" ? 1 : 2);
        return rank(a.status) - rank(b.status);
      });
      const seenTournaments = new Set<string>();
      const picked: any[] = [];
      for (const m of prioritized) {
        if (m.tournament_id) {
          if (seenTournaments.has(m.tournament_id)) continue;
          seenTournaments.add(m.tournament_id);
        }
        picked.push(m);
        if (picked.length >= GUEST_PREVIEW_LIMIT) break;
      }
      return picked;
    }
    const start = (safePage - 1) * MATCHES_PER_PAGE;
    return filteredMatches.slice(start, start + MATCHES_PER_PAGE);
  }, [user, filteredMatches, safePage]);

  const paginatedTournaments = useMemo(() => {
    if (!user) return filteredTournaments.slice(0, GUEST_PREVIEW_LIMIT);
    const start = (safePage - 1) * TOURNAMENTS_PER_PAGE;
    return filteredTournaments.slice(start, start + TOURNAMENTS_PER_PAGE);
  }, [user, filteredTournaments, safePage]);

  return (
    <div className="relative min-h-screen bg-transparent text-on-surface">
      {/* ATMOSPHERE BACKGROUND */}
      <MatchAtmosphereBackground
        sportType={sportFilter !== "all" ? sportFilter : "random"}
        mode="spectator"
      />

      <div className="relative z-10 w-full py-4 sm:py-6 px-3 sm:px-8 max-w-7xl mx-auto">
        {!user && activeTab === "matches" && (
          <GuestLandingHero
            onGetStarted={() => setAuthModal("signup")}
            onExploreLive={() => {
              document.getElementById("live-feed")?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        )}

        {!user ? (
          activeTab !== "following" && (
            <div id="live-feed" className="flex items-center gap-4 mb-5 sm:mb-6 pt-2">
              <div className="h-px flex-1 bg-outline-variant" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-text-secondary shrink-0">
                {activeTab === "tournaments"
                  ? locale === "pt"
                    ? "Torneios Recentes"
                    : "Recent Tournaments"
                  : locale === "pt"
                  ? "Jogos em Direto e Recentes"
                  : "Live & Recent Matches"}
              </h2>
              <div className="h-px flex-1 bg-outline-variant" />
            </div>
          )
        ) : (
          <>
            {/* Unified Compact Command Card + Integrated Date Strip */}
            <div
              id="live-feed"
              className="relative z-20 flex flex-col gap-2.5 mb-4 sm:mb-5 bg-surface-container/80 backdrop-blur-md p-2.5 sm:p-3 rounded-2xl border border-outline-variant shadow-sm"
            >
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2.5 sm:gap-3">
          {/* Top (mobile) / Left (desktop): Following Filter + Search */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 shrink-0">
            {/* Favorites/Following Type Segmented Control */}
            {activeTab === "following" && user && (followedMatches.length > 0 || followedTournaments.length > 0) && (
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-surface-container-high border border-outline-variant">
                <button
                  type="button"
                  onClick={() => setFollowingFilter("all")}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    followingFilter === "all"
                      ? "bg-surface-container text-text-primary shadow-sm border border-outline-variant"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {t("home.allFollowed")} ({followedMatches.length + followedTournaments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFollowingFilter("matches")}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    followingFilter === "matches"
                      ? "bg-surface-container text-text-primary shadow-sm border border-outline-variant"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {t("home.matchesTab")} ({followedMatches.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFollowingFilter("tournaments")}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    followingFilter === "tournaments"
                      ? "bg-surface-container text-text-primary shadow-sm border border-outline-variant"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {t("home.tournamentsTab")} ({followedTournaments.length})
                </button>
              </div>
            )}

            {/* Search Box with Organizer quick-jump (+ mobile create button on Row 1) */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex items-center flex-1 min-w-0 sm:w-64 md:w-80 lg:w-96">
              <span className="material-symbols-outlined absolute left-3.5 text-[17px] text-text-muted pointer-events-none">
                search
              </span>
              <input
                type="text"
                placeholder={
                  locale === "pt"
                    ? "Pesquisar jogos, torneios, @utilizadores ou cidade..."
                    : "Search matches, tournaments, @users, or city..."
                }
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-9 bg-surface-container-lowest text-text-primary text-xs sm:text-[13px] font-medium pl-10 pr-10 rounded-xl border border-outline-variant outline-none focus:border-text-secondary transition-colors placeholder:text-text-muted"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  aria-label={t("common.clearFilters")}
                  className="absolute right-3.5 text-text-muted hover:text-text-primary transition-colors cursor-pointer flex items-center justify-center"
                >
                  <span
                    className="material-symbols-outlined text-[18px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    cancel
                  </span>
                </button>
              )}

              {searchFocused && hasQuickJumpResults && (
                <div className="absolute left-0 top-full mt-2 w-full sm:w-[340px] lg:w-96 max-h-80 overflow-y-auto bg-surface-container-high border border-outline rounded-xl shadow-2xl shadow-black/70 ring-1 ring-white/10 z-40 py-1.5 divide-y divide-outline-variant">
                  {matchingOrganizers.length > 0 && (
                    <div className="py-1">
                      <div className="px-3 py-1 text-[11px] font-semibold text-text-secondary">
                        {locale === "pt" ? "Organizadores" : "Organizers"}
                      </div>
                      {matchingOrganizers.map((org) => (
                        <Link
                          key={org.username}
                          href={`/user/${encodeURIComponent(org.username)}`}
                          className="flex items-center justify-between gap-2.5 px-3 py-1.5 hover:bg-surface-container-high transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-6 h-6 rounded-md bg-surface-container-high border border-outline-variant flex items-center justify-center text-[10px] font-medium text-text-secondary shrink-0">
                              {org.username.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-text-primary truncate">
                                @{org.username}
                              </div>
                              <div className="text-[11px] text-text-muted truncate">
                                {org.matches} {t("home.matchesCount").toLowerCase()} • {org.tournaments}{" "}
                                {t("home.tournamentsCount").toLowerCase()}
                              </div>
                            </div>
                          </div>
                          <span className="material-symbols-outlined text-[15px] text-text-muted shrink-0">
                            arrow_forward
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {matchingQuickTournaments.length > 0 && (
                    <div className="py-1">
                      <div className="px-3 py-1 text-[11px] font-semibold text-text-secondary">
                        {t("home.tournamentsTab")}
                      </div>
                      {matchingQuickTournaments.map((tourn) => (
                        <Link
                          key={tourn.id}
                          href={`/tournament/${tourn.id}`}
                          className="flex items-center justify-between gap-2.5 px-3 py-1.5 hover:bg-surface-container-high transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-6 h-6 rounded-md bg-surface-container-high border border-outline-variant flex items-center justify-center shrink-0">
                              <SportIcon sport={tourn.sport_type} className="text-[13px] text-text-secondary" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-text-primary truncate">
                                {tourn.name}
                              </div>
                              <div className="text-[11px] text-text-muted truncate">
                                {getSportTranslation(tourn.sport_type, t)}
                                {tourn.organizer?.username ? ` • @${tourn.organizer.username}` : ""}
                              </div>
                            </div>
                          </div>
                          <span className="material-symbols-outlined text-[15px] text-text-muted shrink-0">
                            arrow_forward
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {matchingQuickMatches.length > 0 && (
                    <div className="py-1">
                      <div className="px-3 py-1 text-[11px] font-semibold text-text-secondary">
                        {t("home.matchesTab")}
                      </div>
                      {matchingQuickMatches.map((m) => {
                        const team0 = formatTeamOrPlayerName(m.participants?.[0]?.name) || "TBD";
                        const team1 = formatTeamOrPlayerName(m.participants?.[1]?.name) || "TBD";
                        return (
                          <Link
                            key={m.id}
                            href={`/match/${m.id}`}
                            className="flex items-center justify-between gap-2.5 px-3 py-1.5 hover:bg-surface-container-high transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-6 h-6 rounded-md bg-surface-container-high border border-outline-variant flex items-center justify-center shrink-0">
                                <SportIcon sport={m.sport_type} className="text-[13px] text-text-secondary" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-text-primary truncate">
                                  {team0} vs {team1}
                                </div>
                                <div className="text-[11px] text-text-muted truncate">
                                  {m.tournaments?.name || getSportTranslation(m.sport_type, t)}
                                  {m.organizer?.username ? ` • @${m.organizer.username}` : ""}
                                </div>
                              </div>
                            </div>
                            <span className="material-symbols-outlined text-[15px] text-text-muted shrink-0">
                              arrow_forward
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
            {user && activeTab === "matches" && (
              <button
                type="button"
                onClick={() => router.push("/my-matches?create=true")}
                aria-label={t("common.newMatch")}
                title={t("common.newMatch")}
                className="sm:hidden h-9 w-9 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-sm"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
              </button>
            )}
            {user && activeTab === "tournaments" && (
              <button
                type="button"
                onClick={() => router.push("/my-tournaments?create=true")}
                aria-label={t("common.newTournament")}
                title={t("common.newTournament")}
                className="sm:hidden h-9 w-9 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-sm"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
              </button>
            )}
            </div>
          </div>

          {/* Mobile Row 2: Equal 50/50 Filter Pills */}
          <div className="grid grid-cols-2 gap-2 sm:hidden">
            <SelectField
              variant="pill"
              label={t("common.sport")}
              value={sportFilter}
              onChange={(val) => {
                setSportFilter(val);
                setCurrentPage(1);
              }}
              options={sportOptions}
            />
            <SelectField
              variant="pill"
              label={t("common.status")}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setCurrentPage(1);
              }}
              options={[
                { value: "all", label: t("status.all") },
                { value: "ongoing", label: t("status.live") },
                { value: "scheduled", label: t("status.scheduled") },
                { value: "completed", label: t("status.completed") },
              ]}
            />
          </div>

          {/* Desktop: Dropdowns on left, Action on right */}
          <div className="hidden sm:flex items-center justify-between sm:flex-1 gap-2.5">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-wrap">
              {/* Sport Filter */}
              <SelectField
                variant="inline"
                label={t("common.sport")}
                value={sportFilter}
                onChange={(val) => {
                  setSportFilter(val);
                  setCurrentPage(1);
                }}
                options={sportOptions}
              />

              {/* Divider */}
              <div className="hidden sm:block h-5 w-px bg-outline-variant/60 shrink-0" />

              {/* Status Filter */}
              <SelectField
                variant="inline"
                label={t("common.status")}
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setCurrentPage(1);
                }}
                options={[
                  { value: "all", label: t("status.all") },
                  { value: "ongoing", label: t("status.live") },
                  { value: "scheduled", label: t("status.scheduled") },
                  { value: "completed", label: t("status.completed") },
                ]}
              />

              {/* Date Sort (Tournaments tab only; Matches uses Date Strip below) */}
              {activeTab !== "matches" && (
                <>
                  <div className="hidden sm:block h-5 w-px bg-outline-variant/60 shrink-0" />
                  <SelectField
                    variant="inline"
                    label={t("common.date")}
                    value={dateSort}
                    onChange={(val) => {
                      setDateSort(val as "desc" | "asc");
                      setCurrentPage(1);
                    }}
                    options={[
                      { value: "desc", label: t("common.recentFirst") },
                      { value: "asc", label: t("common.oldestFirst") },
                    ]}
                  />
                </>
              )}

              {/* Clear filters button */}
              {(sportFilter !== "all" ||
                statusFilter !== "all" ||
                searchQuery !== "" ||
                (activeTab !== "matches" && dateSort !== "desc")) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  title={t("common.clearFilters")}
                  className="text-xs font-medium text-text-muted hover:text-text-primary transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">close</span>
                  <span className="hidden md:inline">{t("common.clearFilters")}</span>
                </button>
              )}
            </div>

            {/* Right: Actions & View Mode Toggle */}
            <div className="flex items-center gap-2 shrink-0">
            {user && activeTab === "matches" && (
              <button
                type="button"
                onClick={() => router.push("/my-matches?create=true")}
                aria-label={t("common.newMatch")}
                title={t("common.newMatch")}
                className="h-8 w-8 sm:h-auto sm:w-auto sm:px-3 sm:py-1.5 rounded-lg bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span className="hidden sm:inline">{t("common.newMatch")}</span>
              </button>
            )}

            {user && activeTab === "tournaments" && (
              <button
                type="button"
                onClick={() => router.push("/my-tournaments?create=true")}
                aria-label={t("common.newTournament")}
                title={t("common.newTournament")}
                className="h-8 w-8 sm:h-auto sm:w-auto sm:px-3 sm:py-1.5 rounded-lg bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span className="hidden sm:inline">{t("common.newTournament")}</span>
              </button>
            )}

            {/* View Mode Toggle removed: always list view */}
          </div>
          </div>
          </div>

          {/* Integrated Date Strip (Matches tab) */}
          {activeTab === "matches" && !isSearchingMatches && (
            <div className="border-t border-outline-variant/60 pt-2">
              {/* Desktop 7-day strip */}
              <div className="hidden sm:flex items-center gap-1.5">
                <div className="grid grid-cols-[28px_repeat(7,1fr)_28px] items-center gap-1 flex-1">
                  <button
                    type="button"
                    onClick={() => setStripAnchorDay((d) => shiftDayKey(d, -4))}
                    aria-label={locale === "pt" ? "Dias anteriores" : "Previous days"}
                    className="h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-container-high transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                  </button>
                  {desktopStripDays.map((dayKey) => {
                    const isSelected = dayKey === selectedDay;
                    const isToday = dayKey === todayKey;
                    const hasMatches = activeDaySet.has(dayKey);
                    return (
                      <button
                        key={dayKey}
                        type="button"
                        onClick={() => handleSelectDay(dayKey)}
                        className={`h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-surface-container-highest border border-outline text-text-primary"
                            : "border border-transparent text-text-muted hover:text-text-primary hover:bg-surface-container-high/60"
                        }`}
                      >
                        <span
                          className={`text-[10px] leading-none font-medium ${
                            isToday && !isSelected ? "text-text-primary" : ""
                          }`}
                        >
                          {formatStripWeekday(dayKey, todayKey, locale)}
                        </span>
                        <span className="text-[11.5px] leading-none font-semibold tabular-nums">
                          {formatStripDayMonth(dayKey)}
                        </span>
                        <span
                          className={`w-1 h-1 rounded-full ${
                            !hasMatches
                              ? "opacity-0"
                              : isSelected
                              ? "bg-text-primary"
                              : "bg-text-muted"
                          }`}
                        />
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setStripAnchorDay((d) => shiftDayKey(d, 4))}
                    aria-label={locale === "pt" ? "Próximos dias" : "Next days"}
                    className="h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-container-high transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                  </button>
                </div>
                {!desktopStripDays.includes(todayKey) && (
                  <button
                    type="button"
                    onClick={() => handleSelectDay(todayKey)}
                    className="h-9 px-2.5 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-container-high border border-outline-variant/60 transition-colors cursor-pointer shrink-0"
                  >
                    {locale === "pt" ? "Hoje" : "Today"}
                  </button>
                )}
                <CalendarPopover
                  selectedDay={selectedDay}
                  todayKey={todayKey}
                  activeDays={activeDaySet}
                  locale={locale}
                  onSelectDay={handleSelectDay}
                />
              </div>

              {/* Mobile 5-day strip */}
              <div className="flex sm:hidden items-center gap-1">
                <div className="grid grid-cols-[24px_repeat(5,1fr)_24px] items-center gap-0.5 flex-1">
                  <button
                    type="button"
                    onClick={() => setStripAnchorDay((d) => shiftDayKey(d, -3))}
                    aria-label={locale === "pt" ? "Dias anteriores" : "Previous days"}
                    className="h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">chevron_left</span>
                  </button>
                  {mobileStripDays.map((dayKey) => {
                    const isSelected = dayKey === selectedDay;
                    const isToday = dayKey === todayKey;
                    const hasMatches = activeDaySet.has(dayKey);
                    return (
                      <button
                        key={dayKey}
                        type="button"
                        onClick={() => handleSelectDay(dayKey)}
                        className={`h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-surface-container-highest border border-outline text-text-primary"
                            : "border border-transparent text-text-muted hover:text-text-primary"
                        }`}
                      >
                        <span
                          className={`text-[9.5px] leading-none font-medium ${
                            isToday && !isSelected ? "text-text-primary" : ""
                          }`}
                        >
                          {formatStripWeekday(dayKey, todayKey, locale)}
                        </span>
                        <span className="text-[11px] leading-none font-semibold tabular-nums">
                          {formatStripDayMonth(dayKey)}
                        </span>
                        <span
                          className={`w-1 h-1 rounded-full ${
                            !hasMatches
                              ? "opacity-0"
                              : isSelected
                              ? "bg-text-primary"
                              : "bg-text-muted"
                          }`}
                        />
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setStripAnchorDay((d) => shiftDayKey(d, 3))}
                    aria-label={locale === "pt" ? "Próximos dias" : "Next days"}
                    className="h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                  </button>
                </div>
                {!mobileStripDays.includes(todayKey) && (
                  <button
                    type="button"
                    onClick={() => handleSelectDay(todayKey)}
                    className="h-8 px-2.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-[11px] font-medium text-text-secondary hover:text-text-primary border border-outline-variant/70 transition-colors cursor-pointer shrink-0"
                  >
                    {locale === "pt" ? "Hoje" : "Today"}
                  </button>
                )}
                <CalendarPopover
                  selectedDay={selectedDay}
                  todayKey={todayKey}
                  activeDays={activeDaySet}
                  locale={locale}
                  onSelectDay={handleSelectDay}
                />
              </div>
            </div>
          )}
        </div>
          </>
        )}

      {/* Loading Indicator */}
      {loading ? (
        <div className="py-6">
          <MatchListSkeleton />
        </div>
      ) : (
        <>
          {/* TAB 1: MATCHES */}
          {activeTab === "matches" && (
            <div className="w-full">
              {autoFallbackDay === selectedDay &&
                selectedDay !== todayKey &&
                !isSearchingMatches &&
                filteredMatches.length > 0 && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2 mb-3 rounded-xl bg-surface-container border border-outline-variant/70 text-xs">
                    <span className="text-text-secondary">
                      {locale === "pt"
                        ? `Sem jogos hoje · A mostrar ${formatReadableDay(selectedDay, todayKey, locale)}`
                        : `No matches today · Showing ${formatReadableDay(selectedDay, todayKey, locale)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectDay(todayKey)}
                      className="text-text-primary font-medium hover:underline underline-offset-2 cursor-pointer shrink-0"
                    >
                      {locale === "pt" ? "Ir para Hoje" : "View Today"}
                    </button>
                  </div>
                )}

              {filteredMatches.length === 0 ? (
                <div className="bg-surface-container rounded-2xl p-10 sm:p-12 text-center border border-outline-variant">
                  <div className="w-11 h-11 rounded-xl bg-surface-container-high border border-outline-variant flex items-center justify-center mx-auto mb-3 text-text-secondary">
                    <span className="material-symbols-outlined text-2xl">
                      {isSearchingMatches ? "emoji_events" : "calendar_today"}
                    </span>
                  </div>
                  <h3 className="font-sans font-semibold text-base text-text-primary mb-1.5">
                    {isSearchingMatches
                      ? t("home.noMatchesFound")
                      : locale === "pt"
                      ? `Sem jogos em ${formatReadableDay(selectedDay, todayKey, locale)}`
                      : `No matches on ${formatReadableDay(selectedDay, todayKey, locale)}`}
                  </h3>
                  <p className="text-text-muted text-xs max-w-md mx-auto mb-5 leading-relaxed">
                    {isSearchingMatches
                      ? t("home.noMatchesFilterDesc")
                      : locale === "pt"
                      ? "Navega para um dia com jogos ou cria um novo jogo."
                      : "Jump to a day with scheduled or finished matches, or create a new match."}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {!isSearchingMatches && adjacentActiveDays.prevDay && (
                      <button
                        type="button"
                        onClick={() => handleSelectDay(adjacentActiveDays.prevDay!)}
                        className="px-3.5 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-primary text-xs font-medium border border-outline-variant inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px] text-text-muted">
                          chevron_left
                        </span>
                        {formatShortDay(adjacentActiveDays.prevDay, todayKey, locale)}
                      </button>
                    )}
                    {!isSearchingMatches && selectedDay !== todayKey && (
                      <button
                        type="button"
                        onClick={() => handleSelectDay(todayKey)}
                        className="px-3.5 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-primary text-xs font-medium border border-outline-variant inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {locale === "pt" ? "Hoje" : "Today"}
                      </button>
                    )}
                    {!isSearchingMatches && adjacentActiveDays.nextDay && (
                      <button
                        type="button"
                        onClick={() => handleSelectDay(adjacentActiveDays.nextDay!)}
                        className="px-3.5 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-primary text-xs font-medium border border-outline-variant inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {formatShortDay(adjacentActiveDays.nextDay, todayKey, locale)}
                        <span className="material-symbols-outlined text-[15px] text-text-muted">
                          chevron_right
                        </span>
                      </button>
                    )}
                    {user && (
                      <button
                        type="button"
                        onClick={() => router.push("/my-matches?create=true")}
                        className="px-3.5 py-2 rounded-lg bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">add</span>
                        {t("common.newMatch")}
                      </button>
                    )}
                    {(sportFilter !== "all" || statusFilter !== "all" || searchQuery !== "") && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="px-3.5 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-xs font-medium text-text-secondary hover:text-text-primary transition-colors border border-outline-variant cursor-pointer"
                      >
                        {t("common.clearFilters")}
                      </button>
                    )}
                  </div>
                </div>
              ) : viewMode === "cards" ? (
                /* Cards Grid View */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {paginatedMatches.map((m) => (
                    <MatchCard key={m.id} match={m} />
                  ))}
                </div>
              ) : !user ? (
                <>
                  {/* Guest Flat Preview List (plain SportIcon, no grouping or favorite star) */}
                  <div className="md:hidden space-y-2.5">
                    {paginatedMatches.map((m) => (
                      <MatchListItem key={m.id} match={m} showFavorite={false} />
                    ))}
                  </div>
                  <DataTable
                    data={paginatedMatches}
                    columns={getMatchColumns(t, [], { showFavorite: false })}
                    getRowKey={(m) => m.id}
                    onRowClick={(m) => router.push(`/match/${m.id}`)}
                  />
                </>
              ) : (
                <GroupedMatchList matches={paginatedMatches} />
              )}
            </div>
          )}

          {/* TAB 2: TOURNAMENTS */}
          {activeTab === "tournaments" && (
            <div className="w-full">
              {filteredTournaments.length === 0 ? (
                <div className="bg-surface-container-low rounded-3xl p-12 text-center border border-white/5">
                  <span className="material-symbols-outlined text-4xl text-on-surface-variant/40 mb-3">
                    emoji_events
                  </span>
                  <h3 className="font-headline font-bold text-base text-on-surface mb-1">
                    {t("home.noTournamentsFound")}
                  </h3>
                  <p className="text-on-surface-variant/60 text-xs mb-4">
                    {t("home.noTournamentsFilterDesc")}
                  </p>
                  {(sportFilter !== "all" || statusFilter !== "all" || searchQuery !== "") && (
                    <button
                      onClick={clearFilters}
                      className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 text-xs font-bold text-primary transition-all"
                    >
                      {t("common.clearFilters")}
                    </button>
                  )}
                </div>
              ) : viewMode === "cards" ? (
                /* Cards Grid View */
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {paginatedTournaments.map((tItem) => (
                    <Link
                      key={tItem.id}
                      href={`/tournament/${tItem.id}`}
                      className="w-full group block h-full"
                    >
                      <div className="bg-surface-container rounded-xl p-4 border border-outline-variant hover:border-outline hover:bg-surface-container-high/40 transition-colors flex flex-col justify-between h-full">
                        <div>
                          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-outline-variant/60 min-w-0">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <SportIcon
                                sport={tItem.sport_type}
                                className="text-text-muted group-hover:text-text-primary text-[15px] shrink-0 transition-colors"
                              />
                              <span className="text-xs font-medium text-text-secondary truncate">
                                {getSportTranslation(tItem.sport_type, t)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {tItem.status === "ongoing" ? (
                                <span className="text-xs font-medium text-text-primary flex items-center gap-1.5 shrink-0">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                  {t("status.live")}
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-text-muted shrink-0">
                                  {tItem.status === "completed"
                                    ? t("status.completed")
                                    : t("status.scheduled")}
                                </span>
                              )}
                              <FollowButton
                                entityId={tItem.id}
                                entityType="tournament"
                                variant="icon"
                                followHook={followHook}
                                className="text-text-muted hover:text-text-primary"
                              />
                            </div>
                          </div>

                          <h3 className="text-sm font-semibold text-text-primary mb-1.5 leading-snug">
                            {tItem.name}
                          </h3>

                          <p className="text-xs text-text-muted mb-4">
                            {tItem.settings?.stage_1?.type === "groups"
                              ? t("tournament.groupStage")
                              : tItem.settings?.stage_1?.type === "double_elimination"
                              ? t("tournament.doubleElimination")
                              : t("tournament.singleElimination")}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-outline-variant/60 flex items-center justify-between">
                          <span className="font-mono tabular-nums text-xs text-text-muted">
                            {tItem.start_date
                              ? new Date(tItem.start_date).toLocaleDateString(undefined, {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })
                              : t("home.tbdDate")}
                          </span>
                          <span className="material-symbols-outlined text-[16px] text-text-muted group-hover:text-text-primary transition-colors">
                            arrow_forward
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <DataTable
                  data={paginatedTournaments}
                  columns={getTournamentColumns(t)}
                  getRowKey={(tItem) => tItem.id}
                  onRowClick={(tItem) => router.push(`/tournament/${tItem.id}`)}
                  hideOnMobile={false}
                />
              )}
            </div>
          )}

          {/* TAB 3: FOLLOWING / FAVORITOS */}
          {activeTab === "following" && (
            <div className="w-full">
              {!user ? (
                /* Unauthenticated Call to Action */
                <div className="bg-surface-container rounded-2xl p-8 text-center border border-outline-variant max-w-md mx-auto">
                  <div className="w-12 h-12 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center mx-auto mb-4 text-text-muted">
                    <span className="material-symbols-outlined text-2xl">star</span>
                  </div>
                  <h3 className="font-semibold text-lg mb-1.5 text-text-primary">
                    {t("home.unauthTitle")}
                  </h3>
                  <p className="text-text-muted text-xs mb-5 leading-relaxed">
                    {t("home.unauthDesc")}
                  </p>
                  <button
                    onClick={() => {
                      const params = new URLSearchParams(searchParams.toString());
                      params.set("auth", "login");
                      router.replace(window.location.pathname + "?" + params.toString());
                    }}
                    className="inline-flex items-center gap-1.5 bg-text-primary hover:bg-white text-surface-container-lowest px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">login</span>
                    {t("home.unauthSignIn")}
                  </button>
                </div>
              ) : followedMatches.length === 0 && followedTournaments.length === 0 ? (
                /* Empty Following State */
                <div className="bg-surface-container rounded-2xl p-8 text-center border border-outline-variant max-w-md mx-auto">
                  <div className="w-12 h-12 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center mx-auto mb-4 text-text-muted">
                    <span className="material-symbols-outlined text-2xl">star_outline</span>
                  </div>
                  <h3 className="font-semibold text-base text-text-primary mb-1">
                    {t("home.emptyFollowingTitle")}
                  </h3>
                  <p className="text-text-muted text-xs max-w-sm mx-auto mb-5">
                    {t("home.emptyFollowingDesc")}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={() => handleTabChange("matches")}
                      className="px-3.5 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-primary text-xs font-medium border border-outline-variant transition-colors cursor-pointer"
                    >
                      {t("home.exploreMatches")}
                    </button>
                    <button
                      onClick={() => handleTabChange("tournaments")}
                      className="px-3.5 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-primary text-xs font-medium border border-outline-variant transition-colors cursor-pointer"
                    >
                      {t("home.exploreTournaments")}
                    </button>
                  </div>
                </div>
              ) : (
                /* Followed Items List */
                <div className="space-y-6">

                  {/* Followed Matches Section */}
                  {(followingFilter === "all" || followingFilter === "matches") && followedMatches.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
                        <span className="material-symbols-outlined text-[16px] text-text-primary">star</span>
                        <span>{t("home.followedMatchesTitle")} ({followedMatches.length})</span>
                      </div>

                      {viewMode === "cards" ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                          {followedMatches.map((m) => (
                            <MatchCard key={m.id} match={m} />
                          ))}
                        </div>
                      ) : (
                        <GroupedMatchList matches={followedMatches} />
                      )}
                    </div>
                  )}

                  {/* Followed Tournaments Section */}
                  {(followingFilter === "all" || followingFilter === "tournaments") && followedTournaments.length > 0 && (
                    <div className="space-y-3 pt-4">
                      <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
                        <span className="material-symbols-outlined text-[16px] text-text-primary">emoji_events</span>
                        <span>{t("home.followedTournamentsTitle")} ({followedTournaments.length})</span>
                      </div>

                      {viewMode === "cards" ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {followedTournaments.map((tItem) => (
                            <Link
                              key={tItem.id}
                              href={`/tournament/${tItem.id}`}
                              className="w-full group block h-full"
                            >
                              <div className="bg-surface-container rounded-xl p-4 border border-outline-variant hover:border-outline hover:bg-surface-container-high/40 transition-colors flex flex-col justify-between h-full">
                                <div>
                                  <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-outline-variant/60 min-w-0">
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      <SportIcon
                                        sport={tItem.sport_type}
                                        className="text-text-muted group-hover:text-text-primary text-[15px] shrink-0 transition-colors"
                                      />
                                      <span className="text-xs font-medium text-text-secondary truncate">
                                        {getSportTranslation(tItem.sport_type, t)}
                                      </span>
                                    </div>
                                    <FollowButton
                                      entityId={tItem.id}
                                      entityType="tournament"
                                      variant="icon"
                                      followHook={followHook}
                                      className="text-text-muted hover:text-text-primary"
                                    />
                                  </div>

                                  <h3 className="text-sm font-semibold text-text-primary mb-1.5 leading-snug">
                                    {tItem.name}
                                  </h3>

                                  <p className="text-xs text-text-muted mb-4">
                                    {tItem.settings?.stage_1?.type === "groups"
                                      ? t("tournament.groupStage")
                                      : t("tournament.singleElimination")}
                                  </p>
                                </div>

                                <div className="pt-3 border-t border-outline-variant/60 flex items-center justify-between">
                                  <span className="font-mono tabular-nums text-xs text-text-muted">
                                    {tItem.start_date
                                      ? new Date(tItem.start_date).toLocaleDateString(undefined, {
                                          day: "numeric",
                                          month: "short",
                                          year: "numeric",
                                        })
                                      : t("home.tbdDate")}
                                  </span>
                                  <span className="material-symbols-outlined text-[16px] text-text-muted group-hover:text-text-primary transition-colors">
                                    arrow_forward
                                  </span>
                                </div>
                              </div>
                            </Link>
                          ))}
                        </div>
                      ) : (
                        /* Desktop Data Table View for Tournaments */
                        <DataTable
                          data={followedTournaments}
                          columns={getTournamentColumns(t)}
                          getRowKey={(tItem) => tItem.id}
                          onRowClick={(tItem) => router.push(`/tournament/${tItem.id}`)}
                          hideOnMobile={false}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Pagination Controls */}
          {user && (
            <Pagination
              currentPage={safePage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          )}
        </>
      )}

      {!user && <TechnicalCapabilitiesSection />}

      {/* Authentication Modal (Preserved for full compatibility with tests & auth flow) */}
      {authModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-surface-container border border-outline-variant rounded-xl p-6 max-w-md w-full relative">
            <button
              onClick={closeAuthModal}
              aria-label="Close"
              className="absolute top-5 right-5 text-text-muted hover:text-text-primary transition-colors cursor-pointer p-1 rounded-lg hover:bg-surface-container-high"
            >
              <span className="material-symbols-outlined text-lg leading-none">close</span>
            </button>

            <div className="text-left mb-5 pr-8">
              <h2 className="font-sans text-lg font-semibold tracking-tight text-text-primary">
                {authModal === "signup"
                  ? t("auth.createAccount")
                  : authModal === "forgot"
                  ? t("auth.forgotPasswordTitle")
                  : t("auth.signInBtn")}
              </h2>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                {authModal === "signup"
                  ? t("auth.joinSubtitle")
                  : authModal === "forgot"
                  ? t("auth.forgotPasswordSubtitle")
                  : t("auth.manageSubtitle")}
              </p>
            </div>

            {forgotEmailSent ? (
              <div className="text-center py-4">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <span className="material-symbols-outlined text-2xl">mark_email_read</span>
                </div>
                <h3 className="text-base font-semibold text-text-primary mb-1">
                  {t("auth.resetEmailSentTitle")}
                </h3>
                <p className="text-xs text-text-muted mb-5 leading-relaxed">
                  {t("auth.resetEmailSentMessage")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAuthModal("login");
                    setForgotEmailSent(false);
                  }}
                  className="w-full bg-text-primary hover:bg-white text-surface-container-lowest py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                >
                  {t("auth.backToSignIn")}
                </button>
              </div>
            ) : mfaFactorId ? (
              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">
                    {locale === "pt"
                      ? "Código de Autenticação (6 dígitos)"
                      : "Authenticator Code (6 digits)"}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    required
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="123456"
                    className="w-full bg-surface-container-high text-text-primary px-3.5 py-2.5 rounded-lg border border-outline-variant outline-none focus:border-outline-focus transition-colors text-sm font-mono tracking-widest placeholder:text-text-muted/50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || mfaCode.length < 6}
                  className="w-full bg-text-primary hover:bg-white text-surface-container-lowest py-2.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting
                    ? t("auth.processing")
                    : locale === "pt"
                    ? "Verificar Código"
                    : "Verify Code"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMfaFactorId(null);
                    setMfaCode("");
                  }}
                  className="w-full text-xs text-text-muted hover:text-text-primary py-1.5 transition-colors cursor-pointer"
                >
                  {t("auth.backToSignIn")}
                </button>
              </form>
            ) : (
              <>
                {authModal !== "forgot" && (
                  <div className="space-y-2.5 mb-4">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleOAuthSignIn("google")}
                      className="w-full flex items-center justify-center gap-2.5 bg-surface-container-high hover:bg-surface-container-highest text-text-primary border border-outline-variant py-2.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                      </svg>
                      <span>{locale === "pt" ? "Continuar com Google" : "Continue with Google"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleOAuthSignIn("apple")}
                      className="w-full flex items-center justify-center gap-2.5 bg-black hover:bg-neutral-900 text-white border border-white/15 py-2.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01ZM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25Z" />
                      </svg>
                      <span>{locale === "pt" ? "Continuar com Apple" : "Continue with Apple"}</span>
                    </button>

                    <div className="relative flex py-1 items-center">
                      <div className="flex-grow border-t border-outline-variant/60" />
                      <span className="flex-shrink mx-3 text-[11px] uppercase tracking-wider text-text-muted">
                        {locale === "pt" ? "ou" : "or"}
                      </span>
                      <div className="flex-grow border-t border-outline-variant/60" />
                    </div>
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="space-y-4">
                  {authModal === "signup" && (
                    <div>
                      <label className="block text-xs font-medium text-text-secondary mb-1.5">
                        {t("auth.username")}
                      </label>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={t("auth.usernamePlaceholder")}
                        className="w-full bg-surface-container-high text-text-primary px-3.5 py-2.5 rounded-lg border border-outline-variant outline-none focus:border-outline-focus transition-colors text-xs font-medium placeholder:text-text-muted/50"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1.5">
                      {t("auth.email")}
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t("auth.emailPlaceholder")}
                      required
                      className="w-full bg-surface-container-high text-text-primary px-3.5 py-2.5 rounded-lg border border-outline-variant outline-none focus:border-outline-focus transition-colors text-xs font-medium placeholder:text-text-muted/50"
                    />
                  </div>

                  {authModal !== "forgot" && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-medium text-text-secondary">
                          {t("auth.password")}
                        </label>
                        {authModal === "login" && (
                          <button
                            type="button"
                            onClick={() => {
                              setAuthModal("forgot");
                              setForgotEmailSent(false);
                            }}
                            className="text-xs text-text-muted hover:text-text-primary hover:underline underline-offset-2 cursor-pointer font-medium transition-colors"
                          >
                            {t("auth.forgotPassword")}
                          </button>
                        )}
                      </div>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t("auth.passwordPlaceholder")}
                        required
                        className="w-full bg-surface-container-high text-text-primary px-3.5 py-2.5 rounded-lg border border-outline-variant outline-none focus:border-outline-focus transition-colors text-xs font-medium placeholder:text-text-muted/50"
                      />
                      {authModal === "signup" && (
                        <p className="text-[11px] text-text-muted mt-1.5 leading-snug">
                          {t("auth.passwordRequirements")}
                        </p>
                      )}
                    </div>
                  )}

                  {authModal === "signup" && (
                    <div>
                      <label className="block text-xs font-medium text-text-secondary mb-1.5">
                        {t("auth.confirmPassword")}
                      </label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={t("auth.confirmPasswordPlaceholder")}
                        className="w-full bg-surface-container-high text-text-primary px-3.5 py-2.5 rounded-lg border border-outline-variant outline-none focus:border-outline-focus transition-colors text-xs font-medium placeholder:text-text-muted/50"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-text-primary hover:bg-white text-surface-container-lowest py-2.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer mt-2"
                  >
                    {isSubmitting
                      ? t("auth.processing")
                      : authModal === "signup"
                      ? t("auth.signUpBtn")
                      : authModal === "forgot"
                      ? t("auth.sendResetLink")
                      : t("auth.signInBtn")}
                  </button>

                  {authModal === "signup" && (
                    <p className="text-[11px] text-text-muted text-center leading-relaxed">
                      {locale === "pt"
                        ? "Ao criar conta, concordas com os nossos "
                        : "By signing up, you agree to our "}
                      <Link
                        href="/terms"
                        onClick={() => setAuthModal(null)}
                        className="text-text-secondary hover:text-text-primary underline underline-offset-2"
                      >
                        {locale === "pt" ? "Termos e Privacidade" : "Terms & Privacy"}
                      </Link>
                      .
                    </p>
                  )}
                </form>

                <div className="mt-5 pt-4 border-t border-outline-variant/60 text-center">
                  {authModal === "forgot" ? (
                    <button
                      type="button"
                      onClick={() => setAuthModal("login")}
                      className="text-xs text-text-primary font-medium hover:underline underline-offset-2 cursor-pointer"
                    >
                      {t("auth.backToSignIn")}
                    </button>
                  ) : authModal === "signup" ? (
                    <p className="text-xs text-text-muted">
                      {t("auth.alreadyHaveAccount")}{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthModal("login");
                          const params = new URLSearchParams(searchParams.toString());
                          params.set("auth", "login");
                          router.replace(window.location.pathname + "?" + params.toString());
                        }}
                        className="text-text-primary font-medium hover:underline underline-offset-2 cursor-pointer"
                      >
                        {t("auth.signInBtn")}
                      </button>
                    </p>
                  ) : (
                    <p className="text-xs text-text-muted">
                      {t("auth.dontHaveAccount")}{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthModal("signup");
                          const params = new URLSearchParams(searchParams.toString());
                          params.set("auth", "signup");
                          router.replace(window.location.pathname + "?" + params.toString());
                        }}
                        className="text-text-primary font-medium hover:underline underline-offset-2 cursor-pointer"
                      >
                        {t("auth.signUpBtn")}
                      </button>
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
