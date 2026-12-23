"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useTranslation } from "@/lib/i18n";
import {
  formatRosterPlayerLabel,
  getVolleyballSetConstraints,
  sanitizePlayerName,
  splitRosterByRole,
  supportsAssists,
  type RosterPlayer,
  type SetSubstitutionEntry,
} from "@/lib/rosters/roster";

export interface PendingAttribution {
  idempotencyKey: string;
  side: "home" | "away";
  label: string;
  kind?: "goal" | "card";
}

interface ScoreAttributionBarProps {
  matchId: string;
  sportType: string;
  pending: PendingAttribution | null;
  players: RosterPlayer[];
  onDismiss: () => void;
  onPlayerAdded?: (side: "home" | "away", player: RosterPlayer) => void;
}

export function ScoreAttributionBar({
  matchId,
  sportType,
  pending,
  players,
  onDismiss,
  onPlayerAdded,
}: ScoreAttributionBarProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";
  const isCard = pending?.kind === "card";
  const allowAssist = !isCard && supportsAssists(sportType);

  const [scorer, setScorer] = useState("");
  const [assist, setAssist] = useState("");
  const [customInput, setCustomInput] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [pickingAssist, setPickingAssist] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!pending) return;
    setScorer("");
    setAssist("");
    setCustomInput("");
    setShowCustomInput(false);
    setIsInteracting(false);
    setPickingAssist(false);
  }, [pending?.idempotencyKey]);

  useEffect(() => {
    if (!pending || isInteracting || showCustomInput) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, 9000);
    return () => clearTimeout(timer);
  }, [pending, pickingAssist, isInteracting, showCustomInput, onDismiss]);

  if (!pending) return null;

  const formatCompactChip = (player: RosterPlayer) => {
    const parts = player.name.trim().split(/\s+/);
    const shortName =
      player.name.length > 14 && parts.length > 1
        ? parts[parts.length - 1]
        : player.name;
    return player.number !== undefined ? `#${player.number} ${shortName}` : shortName;
  };

  const saveAttribution = async (scorerName: string, assistName?: string) => {
    const cleanScorer = sanitizePlayerName(scorerName);
    const cleanAssist = assistName ? sanitizePlayerName(assistName) : undefined;
    if (!cleanScorer) return;

    setSaving(true);
    try {
      const { error } = await supabase.rpc("update_match_event_attribution", {
        p_match_id: matchId,
        p_idempotency_key: pending.idempotencyKey,
        p_attribution: isCard
          ? { player_name: cleanScorer }
          : {
              scorer_name: cleanScorer,
              ...(cleanAssist ? { assist_name: cleanAssist } : {}),
            },
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(
        cleanAssist ? `${cleanScorer} (Ast: ${cleanAssist})` : cleanScorer
      );
      onDismiss();
    } finally {
      setSaving(false);
    }
  };

  const handleChipTap = (player: RosterPlayer) => {
    if (!pickingAssist) {
      if (allowAssist) {
        setScorer(player.name);
        setPickingAssist(true);
      } else {
        saveAttribution(player.name);
      }
    } else {
      saveAttribution(scorer, player.name);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizePlayerName(customInput);
    if (!clean) return;

    if (!pickingAssist && onPlayerAdded) {
      const newPlayer: RosterPlayer = {
        id: `p-${Date.now()}`,
        name: clean,
      };
      onPlayerAdded(pending.side, newPlayer);
    }

    if (!pickingAssist) {
      if (allowAssist) {
        setScorer(clean);
        setCustomInput("");
        setPickingAssist(true);
      } else {
        await saveAttribution(clean);
      }
    } else {
      await saveAttribution(scorer, clean);
    }
  };

  const showingInput = players.length === 0 || showCustomInput;

  return (
    <div
      onPointerDown={() => setIsInteracting(true)}
      onPointerUp={() => setIsInteracting(false)}
      className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-50 w-[min(calc(100vw-1.5rem),540px)] px-3 py-2.5 rounded-xl bg-surface-container-high/95 backdrop-blur-md border border-outline shadow-2xl flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text-primary truncate">
          {pending.label} ·{" "}
          {isCard
            ? isPt ? "Quem viu o cartão?" : "Who was booked?"
            : pickingAssist
            ? isPt ? `Assistência (${scorer})?` : `Assist for ${scorer}?`
            : isPt ? "Quem marcou?" : "Who scored?"}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {pickingAssist && (
            <button
              type="button"
              onClick={() => saveAttribution(scorer)}
              disabled={saving}
              className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-text-primary text-surface-container-lowest cursor-pointer"
            >
              {isPt ? "Guardar" : "Save"}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="text-[11px] text-text-muted hover:text-text-primary cursor-pointer"
          >
            {isPt ? "Ignorar" : "Skip"}
          </button>
        </div>
      </div>

      {!showingInput ? (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap pb-0.5">
          <button
            type="button"
            onClick={() => setShowCustomInput(true)}
            className="px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant hover:border-outline text-xs font-medium text-text-secondary hover:text-text-primary shrink-0 whitespace-nowrap cursor-pointer"
          >
            {isPt ? "+ Nome" : "+ Name"}
          </button>
          {players.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={saving || (pickingAssist && p.name === scorer)}
              onClick={() => {
                setShowCustomInput(false);
                handleChipTap(p);
              }}
              title={formatRosterPlayerLabel(p)}
              className="px-2.5 py-1.5 rounded-lg bg-surface-container border border-outline-variant hover:border-outline text-xs text-text-primary shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              {formatCompactChip(p)}
            </button>
          ))}
        </div>
      ) : (
        <form onSubmit={handleCustomSubmit} className="flex items-center gap-1.5">
          {players.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCustomInput(false)}
              aria-label="Back to players"
              className="px-2 py-1.5 rounded-lg bg-surface-container border border-outline-variant text-xs text-text-muted hover:text-text-primary shrink-0 cursor-pointer"
            >
              ←
            </button>
          )}
          <input
            type="text"
            value={customInput}
            onFocus={() => setIsInteracting(true)}
            onBlur={() => setIsInteracting(false)}
            onChange={(e) => setCustomInput(e.target.value)}
            maxLength={50}
            autoFocus={showCustomInput}
            placeholder={
              isCard
                ? isPt ? "Ou escreva o nome do jogador..." : "Or type player name..."
                : pickingAssist
                ? isPt ? "Nome da assistência..." : "Assist player name..."
                : isPt ? "Ou escreva o nome do marcador..." : "Or type scorer name..."
            }
            className="flex-1 min-w-0 bg-surface-container border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted/60 outline-none"
          />
          <button
            type="submit"
            disabled={saving || !customInput.trim()}
            className="px-3 py-1.5 rounded-lg bg-text-primary text-surface-container-lowest text-xs font-medium disabled:opacity-40 shrink-0 cursor-pointer"
          >
            {isPt ? "OK" : "Tag"}
          </button>
        </form>
      )}
    </div>
  );
}

interface SubstitutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  teamNames: [string, string];
  rosters: [RosterPlayer[], RosterPlayer[]];
  maxSubstitutions?: number | null;
  substitutionsUsed?: { home: number; away: number };
  volleyballSetSubs?: { home: SetSubstitutionEntry[]; away: SetSubstitutionEntry[] };
  onSubmit: (side: "home" | "away", playerOut: string, playerIn: string) => void | Promise<void>;
}

export function SubstitutionModal({
  isOpen,
  onClose,
  teamNames,
  rosters,
  maxSubstitutions = null,
  substitutionsUsed,
  volleyballSetSubs,
  onSubmit,
}: SubstitutionModalProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";
  const [side, setSide] = useState<"home" | "away">("home");
  const [step, setStep] = useState<"out" | "in">("out");
  const [playerOut, setPlayerOut] = useState("");
  const [playerIn, setPlayerIn] = useState("");
  const [showAllInStep, setShowAllInStep] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customName, setCustomName] = useState("");
  const [lastLoggedPill, setLastLoggedPill] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep("out");
    setPlayerOut("");
    setPlayerIn("");
    setShowAllInStep(false);
    setShowCustomInput(false);
    setCustomName("");
    setLastLoggedPill(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const sideIdx = side === "home" ? 0 : 1;
  const list = rosters[sideIdx] || [];
  const { starters, subs, hasRoles } = splitRosterByRole(list);
  const usedCount = side === "home" ? (substitutionsUsed?.home ?? 0) : (substitutionsUsed?.away ?? 0);
  const limitReached = typeof maxSubstitutions === "number" && maxSubstitutions > 0 && usedCount >= maxSubstitutions;
  const vbConstraints = volleyballSetSubs
    ? getVolleyballSetConstraints(volleyballSetSubs[side] || [])
    : null;
  const requiredReturnPlayer =
    step === "in" && vbConstraints
      ? vbConstraints.mustReplaceWith.get(playerOut.trim().toLowerCase())
      : undefined;

  const primaryList = !hasRoles
    ? list
    : step === "out"
    ? starters
    : subs;
  const baseList =
    requiredReturnPlayer || showAllInStep || primaryList.length === 0
      ? list
      : primaryList;
  const visiblePlayers = baseList.filter(
    (p) => {
      if (step === "in" && p.name.toLowerCase() === playerOut.trim().toLowerCase()) {
        return false;
      }
      if (requiredReturnPlayer) {
        return p.name.toLowerCase() === requiredReturnPlayer.toLowerCase();
      }
      return true;
    }
  );

  const resetForNextSub = () => {
    setStep("out");
    setPlayerOut("");
    setPlayerIn("");
    setShowAllInStep(false);
    setShowCustomInput(false);
    setCustomName("");
  };

  const commitSub = async (keepOpen: boolean) => {
    const outClean = sanitizePlayerName(playerOut);
    const inClean = sanitizePlayerName(playerIn);
    if (!outClean || !inClean) return;
    setSubmitting(true);
    try {
      await onSubmit(side, outClean, inClean);
      if (keepOpen) {
        setLastLoggedPill(`${outClean} → ${inClean}`);
        resetForNextSub();
      } else {
        resetForNextSub();
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    await commitSub(false);
  };

  const handleSelectPlayer = (name: string) => {
    if (step === "out") {
      setPlayerOut(name);
      setPlayerIn("");
      setShowAllInStep(false);
      setShowCustomInput(false);
      setCustomName("");
      setStep("in");
    } else {
      setPlayerIn(name);
      setShowCustomInput(false);
      setCustomName("");
    }
  };

  const handleCustomApply = () => {
    const clean = sanitizePlayerName(customName);
    if (!clean) return;
    handleSelectPlayer(clean);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] flex flex-col bg-surface-container border border-outline-variant rounded-2xl p-4 sm:p-5 shadow-2xl text-text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="shrink-0">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-base font-semibold">
              {isPt ? "Registar substituição" : "Log substitution"}
            </h3>
            <div className="flex items-center gap-2">
              {typeof maxSubstitutions === "number" && maxSubstitutions > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums px-2 py-0.5 rounded-md border ${
                    limitReached
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      : "bg-surface-container-high text-text-muted border-outline-variant"
                  }`}
                >
                  {usedCount}/{maxSubstitutions}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="text-text-muted hover:text-text-primary p-1 rounded-lg hover:bg-surface-container-high cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] leading-none">close</span>
              </button>
            </div>
          </div>

          {limitReached && (
            <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200">
              {isPt
                ? `Limite de ${maxSubstitutions} substituições atingido para esta equipa.`
                : `Substitution limit (${maxSubstitutions}) reached for this team.`}
            </div>
          )}

          {lastLoggedPill && (
            <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300">
              {isPt ? `Registada: ${lastLoggedPill}` : `Logged: ${lastLoggedPill}`}
            </div>
          )}

          {requiredReturnPlayer && (
            <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-sky-500/10 border border-sky-500/25 text-[11px] text-sky-200">
              {isPt
                ? `Regra FIVB: ${playerOut} só pode ser substituído por ${requiredReturnPlayer} neste set.`
                : `FIVB rule: ${playerOut} may only be replaced by ${requiredReturnPlayer} this set.`}
            </div>
          )}

          <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant mb-3">
            {(["home", "away"] as const).map((s, idx) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSide(s);
                  resetForNextSub();
                }}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium truncate cursor-pointer ${
                  side === s
                    ? "bg-surface-container text-text-primary border border-outline-variant"
                    : "text-text-muted"
                }`}
              >
                {teamNames[idx]}
              </button>
            ))}
          </div>

          {/* Step Indicator & Breadcrumb */}
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-medium text-text-secondary">
              {step === "out"
                ? isPt ? "1. Quem sai?" : "1. Player Out"
                : isPt ? "2. Quem entra?" : "2. Player In"}
            </span>
            <div className="flex items-center gap-2">
              {step === "in" && playerOut && (
                <button
                  type="button"
                  onClick={() => {
                    setStep("out");
                    setShowAllInStep(false);
                    setShowCustomInput(false);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-[11px] text-rose-300 cursor-pointer"
                >
                  <span>↓ {playerOut}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {hasRoles && list.length > visiblePlayers.length && (
                <button
                  type="button"
                  onClick={() => setShowAllInStep((v) => !v)}
                  className="text-[11px] text-text-muted hover:text-text-primary cursor-pointer"
                >
                  {showAllInStep
                    ? isPt ? "Filtrar" : "Filter"
                    : isPt ? "Mostrar todos" : "Show all"}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleConfirm} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2.5">
            {list.length > 0 && !showCustomInput ? (
              <div className="grid grid-cols-2 gap-1.5">
                {visiblePlayers.map((p) => {
                  const isLocked = Boolean(
                    vbConstraints?.lockedPlayers.has(p.name.trim().toLowerCase())
                  );
                  const selected =
                    (step === "out" && playerOut === p.name) ||
                    (step === "in" && playerIn === p.name);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={isLocked}
                      title={
                        isLocked
                          ? isPt
                            ? "Bloqueado neste set após regresso"
                            : "Locked this set after return"
                          : undefined
                      }
                      onClick={() => handleSelectPlayer(p.name)}
                      className={`min-h-[40px] px-2.5 py-2 rounded-lg text-left text-xs border transition-colors flex items-center justify-between gap-1.5 truncate ${
                        isLocked
                          ? "opacity-40 cursor-not-allowed bg-surface-container-low border-outline-variant text-text-muted"
                          : selected
                          ? step === "out"
                            ? "cursor-pointer bg-rose-500/20 border-rose-500 text-text-primary font-medium"
                            : "cursor-pointer bg-emerald-500/20 border-emerald-500 text-text-primary font-medium"
                          : "cursor-pointer bg-surface-container-high border-outline-variant text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      <span className="truncate">{formatRosterPlayerLabel(p)}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowCustomInput(true)}
                  className="min-h-[40px] px-2.5 py-2 rounded-lg text-left text-xs border border-dashed border-outline-variant text-text-muted hover:text-text-primary cursor-pointer"
                >
                  {isPt ? "+ Outro nome" : "+ Custom name"}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {list.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCustomInput(false)}
                    className="h-9 px-2.5 rounded-lg bg-surface-container-high border border-outline-variant text-xs text-text-muted cursor-pointer"
                  >
                    ←
                  </button>
                )}
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    if (step === "out") setPlayerOut(e.target.value);
                    else setPlayerIn(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && step === "out" && customName.trim()) {
                      e.preventDefault();
                      handleCustomApply();
                    }
                  }}
                  placeholder={
                    step === "out"
                      ? isPt ? "Nome do jogador que sai" : "Player leaving"
                      : isPt ? "Nome do jogador que entra" : "Player entering"
                  }
                  className="flex-1 h-9 bg-surface-container-high border border-outline-variant rounded-lg px-3 text-xs text-text-primary outline-none"
                />
                {step === "out" && customName.trim() && (
                  <button
                    type="button"
                    onClick={handleCustomApply}
                    className="h-9 px-3 rounded-lg bg-text-primary text-surface-container-lowest text-xs font-medium cursor-pointer"
                  >
                    {isPt ? "Seguinte" : "Next"}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 flex gap-2 pt-3 mt-3 border-t border-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-lg bg-transparent hover:bg-surface-container-high text-xs font-medium text-text-secondary border border-outline-variant cursor-pointer"
            >
              {isPt ? "Cancelar" : "Cancel"}
            </button>
            {playerOut.trim() && playerIn.trim() && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void commitSub(true)}
                className="h-10 px-3 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-xs font-medium text-text-primary border border-outline-variant cursor-pointer disabled:opacity-40"
              >
                +1
              </button>
            )}
            <button
              type="submit"
              disabled={submitting || !playerOut.trim() || !playerIn.trim()}
              className="flex-1 h-10 rounded-lg bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              {submitting ? "..." : isPt ? "Confirmar" : "Confirm"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface EditableGoalEvent {
  id: string;
  side: "home" | "away";
  minute?: number;
  kind?: "goal" | "card";
  scorer_name?: string;
  assist_name?: string;
  player_name?: string;
}

interface EventAttributionModalProps {
  isOpen: boolean;
  onClose: () => void;
  matchId: string;
  sportType?: string | null;
  event: EditableGoalEvent | null;
  teamName: string;
  players: RosterPlayer[];
  onSaved?: (
    eventId: string,
    attribution: { scorer_name?: string; assist_name?: string; player_name?: string }
  ) => void;
}

export function EventAttributionModal({
  isOpen,
  onClose,
  matchId,
  sportType,
  event,
  teamName,
  players,
  onSaved,
}: EventAttributionModalProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";
  const isCard = event?.kind === "card";
  const allowAssist = !isCard && supportsAssists(sportType);

  const [scorer, setScorer] = useState("");
  const [assist, setAssist] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !event) return;
    setScorer(event.kind === "card" ? event.player_name || "" : event.scorer_name || "");
    setAssist(event.kind === "card" ? "" : event.assist_name || "");
  }, [isOpen, event?.id]);

  if (!isOpen || !event) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanScorer = sanitizePlayerName(scorer);
    const cleanAssist = sanitizePlayerName(assist);
    if (!cleanScorer) return;

    const attribution = isCard
      ? { player_name: cleanScorer }
      : {
          scorer_name: cleanScorer,
          ...(cleanAssist ? { assist_name: cleanAssist } : {}),
        };

    setSaving(true);
    try {
      const { error } = await supabase.rpc("update_match_event_attribution", {
        p_match_id: matchId,
        p_event_id: event.id,
        p_attribution: attribution,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      onSaved?.(event.id, attribution);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] flex flex-col bg-surface-container border border-outline-variant rounded-2xl p-4 sm:p-5 shadow-2xl text-text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-semibold truncate">
              {isCard
                ? isPt ? "Atribuir cartão" : "Card attribution"
                : isPt ? "Atribuir golo" : "Goal attribution"}
            </h3>
            <p className="text-xs text-text-muted truncate">
              {event.minute ? `${event.minute}' · ` : ""}
              {teamName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-text-muted hover:text-text-primary p-1 rounded-lg hover:bg-surface-container-high cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px] leading-none">close</span>
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-0.5">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-text-secondary">
                {isCard
                  ? isPt ? "Jogador" : "Player"
                  : isPt ? "Marcador" : "Scorer"}
              </label>
              {players.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                  {players.map((p) => (
                    <button
                      key={`sc-${p.id}`}
                      type="button"
                      onClick={() => setScorer(p.name)}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-left text-xs border truncate cursor-pointer ${
                        scorer === p.name
                          ? "bg-surface-container-high border-text-primary text-text-primary font-medium"
                          : "bg-surface-container-low border-outline-variant text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {formatRosterPlayerLabel(p)}
                    </button>
                  ))}
                </div>
              )}
              <input
                type="text"
                required
                value={scorer}
                onChange={(e) => setScorer(e.target.value)}
                maxLength={50}
                placeholder={
                  isCard
                    ? isPt ? "Nome do jogador" : "Player name"
                    : isPt ? "Nome do marcador" : "Scorer name"
                }
                className="w-full h-9 bg-surface-container-high border border-outline-variant rounded-lg px-3 text-xs text-text-primary outline-none"
              />
            </div>

            {allowAssist && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-text-secondary">
                    {isPt ? "Assistência (opcional)" : "Assist (optional)"}
                  </label>
                  {assist && (
                    <button
                      type="button"
                      onClick={() => setAssist("")}
                      className="text-[11px] text-text-muted hover:text-text-primary cursor-pointer"
                    >
                      {isPt ? "Limpar" : "Clear"}
                    </button>
                  )}
                </div>
                {players.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto">
                    {players
                      .filter((p) => p.name.toLowerCase() !== scorer.trim().toLowerCase())
                      .map((p) => (
                        <button
                          key={`as-${p.id}`}
                          type="button"
                          onClick={() => setAssist(p.name)}
                          className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-left text-xs border truncate cursor-pointer ${
                            assist === p.name
                              ? "bg-surface-container-high border-text-primary text-text-primary font-medium"
                              : "bg-surface-container-low border-outline-variant text-text-secondary hover:text-text-primary"
                          }`}
                        >
                          {formatRosterPlayerLabel(p)}
                        </button>
                      ))}
                  </div>
                )}
                <input
                  type="text"
                  value={assist}
                  onChange={(e) => setAssist(e.target.value)}
                  maxLength={50}
                  placeholder={isPt ? "Nome da assistência" : "Assist player name"}
                  className="w-full h-9 bg-surface-container-high border border-outline-variant rounded-lg px-3 text-xs text-text-primary outline-none"
                />
              </div>
            )}
          </div>

          <div className="shrink-0 flex gap-2 pt-3 mt-3 border-t border-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-lg bg-transparent hover:bg-surface-container-high text-xs font-medium text-text-secondary border border-outline-variant cursor-pointer"
            >
              {isPt ? "Cancelar" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={saving || !scorer.trim()}
              className="flex-1 h-10 rounded-lg bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              {saving ? "..." : isPt ? "Guardar" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
