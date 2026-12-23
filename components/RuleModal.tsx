"use client";

import { useState } from "react";
import { useTranslation, getSportTranslation } from "@/lib/i18n";
import type { FootballTieBreaker } from "@/lib/scoring/footballClock";
import { getDefaultTournamentRules, isGoalBasedSport, isRacketGameSport } from "@/lib/sports";
import { getDefaultMaxSubstitutions } from "@/lib/rosters/roster";

interface RuleModalProps {
  roundNum: number;
  initialRules: Record<string, any>;
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    setsOrRules: any,
    pointsOrCourt?: any,
    cap?: any,
    court?: string | null,
    noAd?: boolean,
    eventName?: string | null,
    location?: { city: string | null; country: string | null }
  ) => void;
  sportType?: string;
  initialCourt?: string | null;
  initialCity?: string | null;
  initialCountry?: string | null;
  canEditEventName?: boolean;
  canEditLocation?: boolean;
}

export default function RuleModal({
  roundNum,
  initialRules,
  isOpen,
  onClose,
  onSave,
  sportType,
  initialCourt,
  initialCity,
  initialCountry,
  canEditEventName = false,
  canEditLocation = false,
}: RuleModalProps) {
  const { t, locale } = useTranslation();
  const isPt = locale === "pt";
  const sportDefaults = getDefaultTournamentRules(sportType || "Volleyball");
  const isBasketball = sportType === "Basketball";
  const isFootball = isGoalBasedSport(sportType);
  const isUltimate = sportType === "Ultimate Frisbee";
  const isStrictFootball = sportType === "Football";
  const isVolleyball = sportType === "Volleyball";
  const isTennis = sportType === "Tennis";
  const isPadel = sportType === "Padel";
  const isRacketSport = isRacketGameSport(sportType);

  // Shared
  const [court, setCourt] = useState<string>(initialCourt || "");
  const [city, setCity] = useState<string>(initialCity || "");
  const [country, setCountry] = useState<string>(initialCountry || "");
  const [eventName, setEventName] = useState<string>(initialRules?.event_name || "");

  // Sets-based sports (Volleyball, Tennis, Padel, Pickleball, Badminton, Table Tennis)
  const [sets, setSets] = useState(initialRules?.max_sets || sportDefaults.max_sets || 3);
  const [points, setPoints] = useState(initialRules?.points_per_set || sportDefaults.points_per_set || (isRacketSport ? 6 : 21));
  const [cap, setCap] = useState<number | "">(initialRules?.point_cap ?? sportDefaults.point_cap ?? "");
  const [noAd, setNoAd] = useState<boolean>(initialRules?.no_ad ?? true);

  // Basketball
  const [quarterMinutes, setQuarterMinutes] = useState(initialRules?.quarter_minutes || 10);
  const [shotClockSeconds, setShotClockSeconds] = useState(initialRules?.shot_clock_seconds || 24);
  const [overtimeMinutes, setOvertimeMinutes] = useState(initialRules?.overtime_minutes || 5);
  const [foulsBonus, setFoulsBonus] = useState(initialRules?.fouls_bonus || 5);

  // Football / Futsal
  const [halfMinutes, setHalfMinutes] = useState(initialRules?.half_minutes || sportDefaults.half_minutes || 45);
  const [tieBreaker, setTieBreaker] = useState<FootballTieBreaker>(
    initialRules?.tie_breaker || "none"
  );
  const [extraTimeMinutes, setExtraTimeMinutes] = useState(
    initialRules?.extra_time_minutes || 15
  );
  const [maxSubstitutions, setMaxSubstitutions] = useState<number | null>(
    initialRules && "max_substitutions" in initialRules
      ? (initialRules.max_substitutions ?? null)
      : getDefaultMaxSubstitutions(sportType)
  );

  if (!isOpen) return null;

  const handleSave = () => {
    const trimmedCourt = court.trim() === "" ? null : court.trim();
    const trimmedEventName = eventName.trim() === "" ? null : eventName.trim();
    const location = canEditLocation
      ? {
          city: city.trim() === "" ? null : city.trim(),
          country: country.trim() === "" ? null : country.trim(),
        }
      : undefined;

    if (isBasketball) {
      const savedRules = {
        ...initialRules,
        ...(canEditEventName ? { event_name: trimmedEventName } : {}),
        quarter_minutes: quarterMinutes,
        quarters_count: 4,
        shot_clock_seconds: shotClockSeconds,
        overtime_minutes: overtimeMinutes,
        fouls_bonus: foulsBonus,
        max_substitutions: null,
      };
      if (location) {
        onSave(savedRules, trimmedCourt, undefined, undefined, undefined, undefined, location);
      } else {
        onSave(savedRules, trimmedCourt);
      }
    } else if (isFootball) {
      const savedRules = {
        ...initialRules,
        ...(canEditEventName ? { event_name: trimmedEventName } : {}),
        half_minutes: halfMinutes,
        tie_breaker: tieBreaker,
        extra_time_minutes: extraTimeMinutes,
        max_substitutions: isStrictFootball ? maxSubstitutions : null,
        ...(isUltimate ? { points_per_set: points } : {}),
      };
      if (location) {
        onSave(savedRules, trimmedCourt, undefined, undefined, undefined, undefined, location);
      } else {
        onSave(savedRules, trimmedCourt);
      }
    } else if (isPadel) {
      if (location) {
        onSave(sets, 6, cap === "" ? null : cap, trimmedCourt, noAd, canEditEventName ? trimmedEventName : undefined, location);
      } else {
        onSave(sets, 6, cap === "" ? null : cap, trimmedCourt, noAd, canEditEventName ? trimmedEventName : undefined);
      }
    } else if (isVolleyball) {
      const savedRules = {
        ...initialRules,
        ...(canEditEventName ? { event_name: trimmedEventName } : {}),
        max_sets: sets,
        points_per_set: points,
        point_cap: cap === "" ? null : cap,
        max_substitutions: maxSubstitutions,
      };
      if (location) {
        onSave(savedRules, trimmedCourt, undefined, undefined, undefined, undefined, location);
      } else {
        onSave(savedRules, trimmedCourt);
      }
    } else {
      if (location) {
        onSave(sets, points, cap === "" ? null : cap, trimmedCourt, undefined, canEditEventName ? trimmedEventName : undefined, location);
      } else {
        onSave(sets, points, cap === "" ? null : cap, trimmedCourt, undefined, canEditEventName ? trimmedEventName : undefined);
      }
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[100] animate-in fade-in duration-200">
      <div className="bg-surface-container rounded-2xl p-5 sm:p-7 max-w-md w-full shadow-2xl border border-outline-variant animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <h2 className="text-lg sm:text-xl font-semibold mb-1 tracking-tight text-text-primary">{t("match.editRulesTitle")}</h2>
        <p className="text-text-muted text-xs mb-6">
          {t("match.roundConfiguration", { sport: getSportTranslation(sportType, t) || "Sport", round: roundNum })}
        </p>

        <div className="space-y-4">
          {canEditEventName && (
            <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                {isPt ? "Torneio / Evento (opcional)" : "Tournament / Event Name (optional)"}
              </label>
              <input
                type="text"
                placeholder={isPt ? "ex. Torneio de Verão" : "e.g. Summer Friendly Cup"}
                className="w-full bg-transparent text-base font-semibold text-text-primary outline-none placeholder:text-text-muted/40"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
              />
            </div>
          )}

          <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">
              {isFootball ? t("match.venueStadium") : t("match.venueCourt")}
            </label>
            <input
              type="text"
              placeholder={isBasketball ? "e.g. TD Garden" : isFootball ? "e.g. Estádio da Luz" : "e.g. Center Court"}
              className="w-full bg-transparent text-base font-semibold text-text-primary outline-none placeholder:text-text-muted/40"
              value={court}
              onChange={(e) => setCourt(e.target.value)}
            />
          </div>

          {canEditLocation && (
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                  {isPt ? "Cidade (Opcional)" : "City (Optional)"}
                </label>
                <input
                  type="text"
                  placeholder={isPt ? "ex. Lisboa" : "e.g. Lisbon"}
                  className="w-full bg-transparent text-sm font-semibold text-text-primary outline-none placeholder:text-text-muted/40"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  maxLength={80}
                />
              </div>
              <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                  {isPt ? "País (Opcional)" : "Country (Optional)"}
                </label>
                <input
                  type="text"
                  placeholder={isPt ? "ex. Portugal" : "e.g. Portugal"}
                  className="w-full bg-transparent text-sm font-semibold text-text-primary outline-none placeholder:text-text-muted/40"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  maxLength={80}
                />
              </div>
            </div>
          )}

          {/* Basketball Specific Rules */}
          {isBasketball && (
            <>
              <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                  {t("match.quarterDurationMinutes")}
                </label>
                <div className="flex gap-2">
                  {[10, 12, 8].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setQuarterMinutes(mins)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        quarterMinutes === mins
                          ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                          : "text-text-muted hover:text-text-primary"
                      }`}
                    >
                      {mins} min {mins === 10 ? "(FIBA)" : mins === 12 ? "(NBA)" : ""}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                  {t("match.shotClock")} ({t("match.secondsCount", { count: "" }).trim()})
                </label>
                <input
                  type="number"
                  className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                  value={shotClockSeconds}
                  onChange={(e) => setShotClockSeconds(parseInt(e.target.value) || 24)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                  <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                    {t("match.overtime")} (Min)
                  </label>
                  <input
                    type="number"
                    className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                    value={overtimeMinutes}
                    onChange={(e) => setOvertimeMinutes(parseInt(e.target.value) || 5)}
                  />
                </div>
                <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                  <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                    {t("match.bonusAtFouls")}
                  </label>
                  <input
                    type="number"
                    className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                    value={foulsBonus}
                    onChange={(e) => setFoulsBonus(parseInt(e.target.value) || 5)}
                  />
                </div>
              </div>
            </>
          )}

          {/* Football / Futsal / Ultimate Specific Rules */}
          {isFootball && (
            <>
              {isUltimate && (
                <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                  <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                    {isPt ? "Meta de Pontos (Intervalo automático a metade)" : "Point Target (Halftime at half)"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                    value={points}
                    onChange={(e) => setPoints(Math.max(1, parseInt(e.target.value) || 15))}
                  />
                  <div className="flex gap-2 mt-2">
                    {[11, 13, 15, 22].map((target) => (
                      <button
                        key={target}
                        type="button"
                        onClick={() => setPoints(target)}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          points === target
                            ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                            : "text-text-muted hover:text-text-primary"
                        }`}
                      >
                        {target}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                  {t("match.halfDurationMinutes")}
                </label>
                <input
                  type="number"
                  className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                  value={halfMinutes}
                  onChange={(e) => setHalfMinutes(parseInt(e.target.value) || 45)}
                />
              </div>

              <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                <label className="block text-[11px] font-medium text-text-muted mb-2">
                  {isPt ? "Se empatar no fim do tempo regulamentar" : "After Regular Time (if tied)"}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: "none", label: isPt ? "Termina o jogo" : "End match" },
                      { value: "extra_time", label: isPt ? "Prolongamento" : "Extra Time" },
                      { value: "penalties", label: isPt ? "Penáltis" : "Penalties" },
                      {
                        value: "extra_time_and_penalties",
                        label: isPt ? "Prol. + Penáltis" : "Extra Time + Pen.",
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTieBreaker(opt.value)}
                      className={`py-2 px-2.5 rounded-lg text-xs font-medium transition-colors text-center ${
                        tieBreaker === opt.value
                          ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                          : "text-text-muted hover:text-text-primary border border-transparent"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(tieBreaker === "extra_time" || tieBreaker === "extra_time_and_penalties") && (
                <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                  <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                    {isPt
                      ? "Duração de cada parte do prolongamento (Min)"
                      : "Extra Time Half Duration (Minutes)"}
                  </label>
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="number"
                      className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                      value={extraTimeMinutes}
                      onChange={(e) => setExtraTimeMinutes(parseInt(e.target.value) || 15)}
                    />
                    <span className="text-xs text-text-muted whitespace-nowrap">
                      2 × {extraTimeMinutes} min
                    </span>
                  </div>
                </div>
              )}
            </>
          )}

          {isStrictFootball && (
            <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
              <label className="block text-[11px] font-medium text-text-muted mb-2">
                {isPt ? "Substituições por equipa" : "Substitutions per team"}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { value: null, label: isPt ? "Ilimitadas" : "Unlimited" },
                    { value: 3, label: "3" },
                    { value: 5, label: "5" },
                    { value: 6, label: "6" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setMaxSubstitutions(opt.value)}
                    className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors text-center cursor-pointer ${
                      maxSubstitutions === opt.value
                        ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                        : "text-text-muted hover:text-text-primary border border-transparent"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Volleyball & Tennis Rules */}
          {!isBasketball && !isFootball && (
            <>
              <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                  {t("match.maximumSets")}
                </label>
                <input
                  type="number"
                  className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                  value={sets}
                  onChange={(e) => setSets(parseInt(e.target.value) || 1)}
                />
              </div>

              {isPadel && (
                <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant flex items-center justify-between">
                  <div>
                    <label className="block text-[11px] font-medium text-text-primary mb-0.5">
                      {t("match.goldenPoint")}
                    </label>
                    <p className="text-[11px] text-text-muted">
                      {t("match.goldenPointDesc")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNoAd(!noAd)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors border border-outline-variant ${
                      noAd
                        ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                        : "bg-surface-container text-text-muted"
                    }`}
                  >
                    {noAd ? t("match.active") : t("match.inactive")}
                  </button>
                </div>
              )}

              {!isRacketSport && (
                <>
                  <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                    <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                      {t("match.pointsPerSet")}
                    </label>
                    <input
                      type="number"
                      className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                      value={points}
                      onChange={(e) => setPoints(parseInt(e.target.value) || 1)}
                    />
                  </div>

                  <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                    <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                      {t("match.pointCapOptional")}
                    </label>
                    <input
                      type="number"
                      className="w-full bg-transparent text-base font-semibold text-text-primary outline-none"
                      placeholder={t("match.noCap")}
                      value={cap}
                      onChange={(e) => setCap(e.target.value === "" ? "" : parseInt(e.target.value))}
                    />
                  </div>

                  {isVolleyball && (
                    <div className="p-3.5 bg-surface-container-high rounded-xl border border-outline-variant">
                      <label className="block text-[11px] font-medium text-text-muted mb-2">
                        {isPt ? "Substituições por equipa (por set)" : "Substitutions per team (per set)"}
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { value: null, label: isPt ? "Ilimitadas" : "Unlimited" },
                            { value: 6, label: "6" },
                            { value: 12, label: "12" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={String(opt.value)}
                            type="button"
                            onClick={() => setMaxSubstitutions(opt.value)}
                            className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors text-center cursor-pointer ${
                              maxSubstitutions === opt.value
                                ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                                : "text-text-muted hover:text-text-primary border border-transparent"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          <div className="flex gap-3 pt-3">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-transparent hover:bg-surface-container-high border border-outline-variant text-text-secondary rounded-lg font-medium text-xs transition-colors"
            >
              {t("common.cancel")}
            </button>
            <button
              onClick={handleSave}
              className="flex-1 bg-text-primary hover:bg-white text-surface-container-lowest py-2.5 px-4 rounded-lg font-medium text-xs transition-colors cursor-pointer"
            >
              {t("match.saveRules")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
