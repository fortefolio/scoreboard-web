"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getLocalDayKey, parseDayKey } from "@/lib/matchDayFilter";
import { useTranslation } from "@/lib/i18n";

interface CalendarPopoverProps {
  selectedDay: string;
  todayKey: string;
  activeDays: Set<string>;
  locale: string;
  onSelectDay: (dayKey: string) => void;
}

export default function CalendarPopover({
  selectedDay,
  todayKey,
  activeDays,
  locale,
  onSelectDay,
}: CalendarPopoverProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedDate = useMemo(() => parseDayKey(selectedDay), [selectedDay]);
  const [viewYear, setViewYear] = useState(() => selectedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => selectedDate.getMonth());

  useEffect(() => {
    if (open) {
      setViewYear(selectedDate.getFullYear());
      setViewMonth(selectedDate.getMonth());
    }
  }, [open, selectedDate]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  const monthLabel = useMemo(() => {
    const intlLocale = locale === "pt" ? "pt-PT" : locale === "es" ? "es-ES" : "en-GB";
    return new Intl.DateTimeFormat(intlLocale, {
      month: "long",
      year: "numeric",
    }).format(new Date(viewYear, viewMonth, 1));
  }, [viewYear, viewMonth, locale]);

  const weekdayHeaders = useMemo(() => {
    const baseMonday = new Date(2026, 10, 30); // Mon 30 Nov 2026
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + i);
      const intlLocale = locale === "pt" ? "pt-PT" : locale === "es" ? "es-ES" : "en-US";
      return new Intl.DateTimeFormat(intlLocale, {
        weekday: "short",
      })
        .format(d)
        .replace(".", "")
        .slice(0, 2);
    });
  }, [locale]);

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Monday-first offset (0 = Mon .. 6 = Sun)
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const result: Array<{ dayKey: string; dayNum: number } | null> = [];
    for (let i = 0; i < startOffset; i++) result.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const key = getLocalDayKey(new Date(viewYear, viewMonth, d, 12, 0, 0));
      result.push({ dayKey: key, dayNum: d });
    }
    return result;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t("common.pickDate")}
        title={t("common.pickDate")}
        className={`h-9 w-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
          open
            ? "bg-surface-container-highest border-outline text-text-primary"
            : "bg-surface-container-low border-outline-variant/60 text-text-muted hover:text-text-primary hover:bg-surface-container-high"
        }`}
      >
        <span className="material-symbols-outlined text-[16px]">calendar_month</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-surface-container-high border border-outline shadow-2xl shadow-black/70 ring-1 ring-white/10 p-3 z-50">
          <div className="flex items-center justify-between mb-2.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label={t("common.previousMonth")}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-container-highest transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
            </button>
            <span className="text-xs font-semibold text-text-primary capitalize">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label={t("common.nextMonth")}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-container-highest transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {weekdayHeaders.map((wd) => (
              <div
                key={wd}
                className="text-center text-[10px] font-medium text-text-muted py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} className="h-8" />;
              const isSelected = cell.dayKey === selectedDay;
              const isToday = cell.dayKey === todayKey;
              const hasMatches = activeDays.has(cell.dayKey);
              return (
                <button
                  key={cell.dayKey}
                  type="button"
                  onClick={() => {
                    onSelectDay(cell.dayKey);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-lg flex flex-col items-center justify-center gap-0.5 text-xs tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-text-primary text-surface-container-lowest font-semibold"
                      : isToday
                      ? "bg-surface-container-highest text-text-primary border border-outline font-medium"
                      : "text-text-secondary hover:text-text-primary hover:bg-surface-container-highest/70"
                  }`}
                >
                  <span className="leading-none">{cell.dayNum}</span>
                  <span
                    className={`w-1 h-1 rounded-full ${
                      !hasMatches
                        ? "opacity-0"
                        : isSelected
                        ? "bg-surface-container-lowest"
                        : "bg-text-primary"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {selectedDay !== todayKey && (
            <div className="mt-2.5 pt-2 border-t border-outline-variant/60 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onSelectDay(todayKey);
                  setOpen(false);
                }}
                className="text-xs font-medium text-text-primary hover:underline underline-offset-2 cursor-pointer"
              >
                {t("common.jumpToToday")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
