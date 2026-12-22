"use client";

import Link from "next/link";
import SportIcon from "@/components/SportIcon";
import { countSetsWon, extractSetsData } from "@/lib/scoring/sets";
import { extractMatchSetEntries } from "@/components/entityTableColumns";
import { formatTeamOrPlayerName } from "@/lib/utils/formatName";
import { useTranslation, getSportTranslation } from "@/lib/i18n";
import { FollowButton, SportFavoriteButton } from "@/components/FollowButton";
import { isGoalBasedSport } from "@/lib/sports";

export default function MatchListItem({
  match,
  showFavorite = true,
  showMeta = true,
  flat = false,
}: {
  match: any;
  showFavorite?: boolean;
  showMeta?: boolean;
  flat?: boolean;
}) {
  const { t } = useTranslation();

  const rawSetData = extractSetsData(match.scores);
  const setsWon = [countSetsWon(rawSetData, 0), countSetsWon(rawSetData, 1)];
  const isGoalSport = isGoalBasedSport(match.sport_type);
  const isPointsBased = isGoalSport || match.sport_type === "Basketball";

  const getMainScore = (idx: number) => {
    if (match.scores?.walkover) {
      return match.scores.winner_index === idx ? "W.O." : "–";
    }
    if (isGoalSport) {
      return (
        match.scores?.football?.goals?.[idx] ??
        match.scores?.goals?.[idx] ??
        match.scores?.current?.[idx === 0 ? "home" : "away"] ??
        0
      );
    }
    if (match.sport_type === "Basketball") {
      return (
        match.scores?.basketball?.total_points?.[idx] ??
        match.scores?.total_points?.[idx] ??
        match.scores?.current?.[idx === 0 ? "home" : "away"] ??
        0
      );
    }
    return setsWon[idx];
  };

  const name0 =
    formatTeamOrPlayerName(match.participants?.[0]?.name) ||
    t("common.teamDefault", { num: "A" });
  const name1 =
    formatTeamOrPlayerName(match.participants?.[1]?.name) ||
    t("common.teamDefault", { num: "B" });

  const isScheduled = match.status === "scheduled";
  const score0 = isScheduled ? "–" : getMainScore(0);
  const score1 = isScheduled ? "–" : getMainScore(1);
  const isOngoing = match.status === "ongoing";
  const isCompleted = match.status === "completed";
  const setEntries = !isScheduled ? extractMatchSetEntries(match) : [];
  const city = match.location_city || match.tournaments?.location_city || "";
  const country = match.location_country || match.tournaments?.location_country || "";
  const locationText = [city, country].filter(Boolean).join(", ");
  const organizerUsername = match.organizer?.username || null;
  const metaParts = [
    organizerUsername ? `@${organizerUsername}` : null,
    locationText || null,
  ].filter(Boolean);

  return (
    <div
      className={`w-full bg-surface-container overflow-hidden flex flex-col hover:bg-surface-container-high/40 transition-colors ${
        flat ? "" : "rounded-xl border border-outline-variant"
      }`}
      style={{
        backgroundImage:
          "linear-gradient(180deg, rgba(255, 255, 255, 0.045) 0%, rgba(255, 255, 255, 0) 68%)",
      }}
    >
      {/* Small Header: @organizer · City, Country (left) + Live/Status (right) */}
      <div className="px-3 pt-2 pb-1 flex items-center justify-between gap-2 min-w-0">
        <div
          className="flex items-center min-w-0 flex-1 text-[11px] text-text-muted"
          title={showMeta && metaParts.length > 0 ? metaParts.join(" · ") : undefined}
        >
          {showMeta && organizerUsername && (
            <span className={`truncate min-w-0 ${city || country ? "max-w-[38%]" : ""}`}>
              @{organizerUsername}
            </span>
          )}
          {showMeta && organizerUsername && (city || country) && (
            <span className="shrink-0 mx-1">·</span>
          )}
          {showMeta && city && (
            <span className={`truncate min-w-0 ${country ? "max-w-[42%]" : ""}`}>
              {city}
            </span>
          )}
          {showMeta && city && country && <span className="shrink-0 mr-1">,</span>}
          {showMeta && country && (
            <span className="truncate min-w-0 shrink-0 max-w-[34%]">
              {country}
            </span>
          )}
        </div>
        <div className="flex items-center justify-end shrink-0">
          {isOngoing ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text-primary whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              {t("status.live")}
            </span>
          ) : (
            <span className="text-[11px] text-text-muted whitespace-nowrap">
              {isCompleted
                ? t("status.completed")
                : match.status === "cancelled"
                ? t("status.cancelled")
                : match.status === "abandoned"
                ? t("status.abandoned")
                : t("status.scheduled")}
            </span>
          )}
        </div>
      </div>

      {/* Main Row: 40px Sport Icon + Teams + Scores */}
      <div className="px-3 pt-1 pb-2.5 flex items-center justify-between gap-2.5">
        {showFavorite ? (
          <SportFavoriteButton
            entityId={match.id}
            entityType="match"
            organizerId={match.organizer_id}
            sport={match.sport_type}
            size="md"
          />
        ) : (
          <div className="w-10 h-10 rounded-xl bg-surface-container-high border border-outline-variant flex items-center justify-center shrink-0">
            <SportIcon sport={match.sport_type} className="text-[22px] text-text-secondary" />
          </div>
        )}

        <Link href={`/match/${match.id}`} className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Teams Column (40px total height to align 1:1 with the sport icon box) */}
          <div className="flex flex-col justify-center gap-1 min-w-0 flex-1">
            <div className="h-[18px] flex items-center min-w-0">
              <span className="text-xs sm:text-sm font-medium text-text-primary truncate leading-none block">
                {name0}
              </span>
            </div>
            <div className="h-[18px] flex items-center min-w-0">
              <span className="text-xs sm:text-sm font-medium text-text-primary truncate leading-none block">
                {name1}
              </span>
            </div>
          </div>
        </Link>

        <div className="flex items-center justify-end gap-2.5 shrink-0">
          {setEntries.length > 0 && (
            <div className="flex items-center gap-1.5 font-digital tabular-nums text-xs text-text-muted leading-tight">
              {setEntries.map((s, idx) => (
                <div key={idx} className="flex flex-col items-center gap-1 min-w-[14px]">
                  <span className={s.isCurrent ? "text-text-secondary" : s.s0 > s.s1 ? "text-text-primary" : ""}>
                    {s.s0}
                  </span>
                  <span className={s.isCurrent ? "text-text-secondary" : s.s1 > s.s0 ? "text-text-primary" : ""}>
                    {s.s1}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-col items-end justify-center gap-1 pl-2.5 border-l border-outline-variant min-w-6">
            <div className="leading-tight">
              <span
                className={`font-digital tabular-nums text-base font-semibold ${
                  isScheduled ? "text-text-muted font-normal" : "text-text-primary"
                }`}
              >
                {score0}
              </span>
            </div>
            <div className="leading-tight">
              <span
                className={`font-digital tabular-nums text-base font-semibold ${
                  isScheduled ? "text-text-muted font-normal" : "text-text-primary"
                }`}
              >
                {score1}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
