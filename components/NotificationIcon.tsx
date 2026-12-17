"use client";

import SportIcon from "@/components/SportIcon";

interface NotificationIconProps {
  title: string;
  data?: Record<string, any>;
  isInvitation?: boolean;
  sizeClass?: string;
}

export function NotificationIcon({
  title,
  data,
  isInvitation = false,
  sizeClass = "text-[16px]",
}: NotificationIconProps) {
  if (isInvitation) {
    return (
      <span className={`material-symbols-outlined ${sizeClass} text-text-secondary leading-none`}>
        sports
      </span>
    );
  }

  const type = data?.type || "";
  const eventKind = data?.event_kind || "";
  const sportType = data?.sport_type || data?.match_details?.sport || data?.match_details?.sport_type;

  if (
    eventKind === "red_card" ||
    title.startsWith("Red Card:") ||
    title.startsWith("Cartão Vermelho")
  ) {
    return <span className="w-2.5 h-3.5 rounded-xs bg-rose-500 inline-block shrink-0" />;
  }

  if (
    eventKind === "yellow_card" ||
    title.startsWith("Yellow Card:") ||
    title.startsWith("Cartão Amarelo")
  ) {
    return <span className="w-2.5 h-3.5 rounded-xs bg-amber-400 inline-block shrink-0" />;
  }

  if (sportType) {
    return <SportIcon sport={sportType} className={`${sizeClass} text-text-secondary`} />;
  }

  if (
    type === "match_started" ||
    eventKind === "match_started" ||
    title.startsWith("Match Started:")
  ) {
    return (
      <span className={`material-symbols-outlined ${sizeClass} text-text-secondary leading-none`}>
        timer
      </span>
    );
  }

  if (
    type === "match_completed" ||
    eventKind === "match_completed" ||
    title.startsWith("Match Ended:")
  ) {
    return (
      <span className={`material-symbols-outlined ${sizeClass} text-text-secondary leading-none`}>
        timer_off
      </span>
    );
  }

  return (
    <span className={`material-symbols-outlined ${sizeClass} text-text-secondary leading-none`}>
      notifications
    </span>
  );
}
