"use client";

import type { NotificationScorePillData } from "@/lib/notifications/formatNotification";

export function NotificationScorePill({ pill }: { pill: NotificationScorePillData }) {
  return (
    <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-surface-container border border-outline-variant/80 flex items-center justify-between gap-2 text-[11px]">
      <span
        className={`truncate flex-1 ${
          pill.updatedSide === "home" ? "font-semibold text-text-primary" : "text-text-secondary"
        }`}
        title={pill.team1}
      >
        {pill.team1}
      </span>
      <span className="font-digital tabular-nums text-xs shrink-0 flex items-center gap-1">
        <span
          className={
            pill.updatedSide === "home"
              ? "px-1.5 py-0.5 rounded bg-text-primary text-surface-container-lowest font-bold"
              : "text-text-muted"
          }
        >
          {pill.score1}
        </span>
        <span className="text-text-muted">-</span>
        <span
          className={
            pill.updatedSide === "away"
              ? "px-1.5 py-0.5 rounded bg-text-primary text-surface-container-lowest font-bold"
              : "text-text-muted"
          }
        >
          {pill.score2}
        </span>
      </span>
      <span
        className={`truncate flex-1 text-right ${
          pill.updatedSide === "away" ? "font-semibold text-text-primary" : "text-text-secondary"
        }`}
        title={pill.team2}
      >
        {pill.team2}
      </span>
    </div>
  );
}
