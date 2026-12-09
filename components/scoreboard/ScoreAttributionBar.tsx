"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useTranslation } from "@/lib/i18n";
import {
  formatRosterPlayerLabel,
  sanitizePlayerName,
  supportsAssists,
  type RosterPlayer,
} from "@/lib/rosters/roster";

export interface PendingAttribution {
  idempotencyKey: string;
  side: "home" | "away";
  label: string;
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
  const allowAssist = supportsAssists(sportType);

  const [scorer, setScorer] = useState("");
  const [assist, setAssist] = useState("");
  const [customInput, setCustomInput] = useState("");
  const [pickingAssist, setPickingAssist] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!pending) return;
    setScorer("");
    setAssist("");
    setCustomInput("");
    setPickingAssist(false);

    const timer = setTimeout(() => {
      onDismiss();
    }, 8000);
    return () => clearTimeout(timer);
  }, [pending?.idempotencyKey]);

  if (!pending) return null;

  const saveAttribution = async (scorerName: string, assistName?: string) => {
    const cleanScorer = sanitizePlayerName(scorerName);
    const cleanAssist = assistName ? sanitizePlayerName(assistName) : undefined;
    if (!cleanScorer) return;

    setSaving(true);
    try {
      const { error } = await supabase.rpc("update_match_event_attribution", {
        p_match_id: matchId,
        p_idempotency_key: pending.idempotencyKey,
        p_attribution: {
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

  return (
    <div className="w-full mb-3 p-3 rounded-xl bg-surface-container-high border border-outline flex flex-col gap-2 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text-primary">
          {pending.label} •{" "}
          {pickingAssist
            ? isPt ? `Assistência (${scorer})?` : `Assist for ${scorer}?`
            : isPt ? "Quem marcou?" : "Who scored?"}
        </span>
        <div className="flex items-center gap-2">
          {pickingAssist && (
            <button
              type="button"
              onClick={() => saveAttribution(scorer)}
              disabled={saving}
              className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-text-primary text-surface-container-lowest cursor-pointer"
            >
              {isPt ? "Guardar sem assistência" : "Save (no assist)"}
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

      {players.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {players.slice(0, 18).map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={saving || (pickingAssist && p.name === scorer)}
              onClick={() => handleChipTap(p)}
              className="px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant hover:border-outline text-xs text-text-primary cursor-pointer disabled:opacity-40"
            >
              {formatRosterPlayerLabel(p)}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleCustomSubmit} className="flex gap-2">
        <input
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          maxLength={50}
          placeholder={
            pickingAssist
              ? isPt ? "Nome da assistência..." : "Assist player name..."
              : isPt ? "Ou escreva o nome do marcador..." : "Or type scorer name..."
          }
          className="flex-1 bg-surface-container border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted/60 outline-none"
        />
        <button
          type="submit"
          disabled={saving || !customInput.trim()}
          className="px-3 py-1.5 rounded-lg bg-text-primary text-surface-container-lowest text-xs font-medium disabled:opacity-40 cursor-pointer"
        >
          {isPt ? "OK" : "Tag"}
        </button>
      </form>
    </div>
  );
}

interface SubstitutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  teamNames: [string, string];
  rosters: [RosterPlayer[], RosterPlayer[]];
  onSubmit: (side: "home" | "away", playerOut: string, playerIn: string) => void | Promise<void>;
}

export function SubstitutionModal({
  isOpen,
  onClose,
  teamNames,
  rosters,
  onSubmit,
}: SubstitutionModalProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";
  const [side, setSide] = useState<"home" | "away">("home");
  const [playerOut, setPlayerOut] = useState("");
  const [playerIn, setPlayerIn] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const sideIdx = side === "home" ? 0 : 1;
  const list = rosters[sideIdx] || [];

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const outClean = sanitizePlayerName(playerOut);
    const inClean = sanitizePlayerName(playerIn);
    if (!outClean || !inClean) return;
    setSubmitting(true);
    try {
      await onSubmit(side, outClean, inClean);
      setPlayerOut("");
      setPlayerIn("");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-surface-container border border-outline-variant rounded-2xl p-5 shadow-2xl text-text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold mb-3">
          {isPt ? "Registar Substituição" : "Log Substitution"}
        </h3>

        <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant mb-4">
          {(["home", "away"] as const).map((s, idx) => (
            <button
              key={s}
              type="button"
              onClick={() => setSide(s)}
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

        <form onSubmit={handleConfirm} className="space-y-3">
          <div>
            <label className="block text-[11px] text-text-muted mb-1">
              {isPt ? "Sai (OUT)" : "Player Out"}
            </label>
            {list.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-1.5 max-h-20 overflow-y-auto">
                {list.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlayerOut(p.name)}
                    className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                      playerOut === p.name
                        ? "bg-rose-500/20 border-rose-500 text-text-primary"
                        : "bg-surface-container-high border-outline-variant text-text-secondary"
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
              value={playerOut}
              onChange={(e) => setPlayerOut(e.target.value)}
              placeholder={isPt ? "Nome do jogador que sai" : "Player leaving"}
              className="w-full bg-surface-container-high border border-outline-variant rounded-lg px-3 py-2 text-xs text-text-primary outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] text-text-muted mb-1">
              {isPt ? "Entra (IN)" : "Player In"}
            </label>
            {list.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-1.5 max-h-20 overflow-y-auto">
                {list.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlayerIn(p.name)}
                    className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                      playerIn === p.name
                        ? "bg-emerald-500/20 border-emerald-500 text-text-primary"
                        : "bg-surface-container-high border-outline-variant text-text-secondary"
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
              value={playerIn}
              onChange={(e) => setPlayerIn(e.target.value)}
              placeholder={isPt ? "Nome do jogador que entra" : "Player entering"}
              className="w-full bg-surface-container-high border border-outline-variant rounded-lg px-3 py-2 text-xs text-text-primary outline-none"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 rounded-xl bg-surface-container-high text-xs text-text-secondary border border-outline-variant cursor-pointer"
            >
              {isPt ? "Cancelar" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={submitting || !playerOut.trim() || !playerIn.trim()}
              className="flex-1 py-2 rounded-xl bg-text-primary text-surface-container-lowest text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              {submitting ? "..." : isPt ? "Confirmar" : "Confirm"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
