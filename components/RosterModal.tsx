"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation } from "@/lib/i18n";
import {
  formatRosterPlayerLabel,
  parseBulkRosterText,
  type RosterPlayer,
} from "@/lib/rosters/roster";

interface RosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  matchId: string;
  teamNames: [string, string];
  initialRosters: [RosterPlayer[], RosterPlayer[]];
  onSaved?: (teamIndex: 0 | 1, players: RosterPlayer[]) => void;
}

export default function RosterModal({
  isOpen,
  onClose,
  matchId,
  teamNames,
  initialRosters,
  onSaved,
}: RosterModalProps) {
  const { supabase } = useAuth();
  const { locale } = useTranslation();
  const isPt = locale === "pt";

  const [activeTeam, setActiveTeam] = useState<0 | 1>(0);
  const [bulkText, setBulkText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const list = initialRosters[activeTeam] || [];
    setBulkText(
      list.map((p) => (p.number !== undefined ? `${p.number} ${p.name}` : p.name)).join("\n")
    );
  }, [isOpen, activeTeam, initialRosters]);

  if (!isOpen) return null;

  const previewPlayers = parseBulkRosterText(bulkText);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { error } = await supabase.rpc("update_match_rosters", {
        p_match_id: matchId,
        p_team_index: activeTeam,
        p_players: previewPlayers,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success(
        isPt
          ? `Plantel de ${teamNames[activeTeam]} guardado (${previewPlayers.length})`
          : `Saved ${teamNames[activeTeam]} roster (${previewPlayers.length} players)`
      );
      if (onSaved) onSaved(activeTeam, previewPlayers);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || (isPt ? "Erro ao guardar plantel." : "Failed to save roster."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-surface-container border border-outline-variant rounded-2xl p-6 shadow-2xl text-text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 text-text-muted hover:text-text-primary transition-colors p-1.5 rounded-lg hover:bg-surface-container-high cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">close</span>
        </button>

        <h2 className="text-base font-semibold text-text-primary tracking-tight pr-6">
          {isPt ? "Plantéis & Jogadores" : "Team Rosters"}
        </h2>
        <p className="text-xs text-text-muted mt-1 mb-4">
          {isPt
            ? "Cole um jogador por linha (ex: 10 João Silva). Não inclua emails ou telefones."
            : "Paste one player per line (e.g. 10 João Silva). Do not include emails or phone numbers."}
        </p>

        {/* Team Switcher */}
        <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant mb-4">
          {[0, 1].map((idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveTeam(idx as 0 | 1)}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium truncate transition-colors cursor-pointer ${
                activeTeam === idx
                  ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              {teamNames[idx]}
            </button>
          ))}
        </div>

        <textarea
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          rows={7}
          placeholder={"10 João Silva\n7 Pedro Costa\nAndré Matos"}
          className="w-full bg-surface-container-high border border-outline-variant rounded-xl p-3 text-xs font-mono text-text-primary placeholder:text-text-muted/50 outline-none focus:border-outline resize-none mb-3"
        />

        <div className="flex items-center justify-between text-[11px] text-text-muted mb-3">
          <span>
            {isPt
              ? `${previewPlayers.length} / 30 jogadores detetados`
              : `${previewPlayers.length} / 30 players parsed`}
          </span>
        </div>

        {previewPlayers.length > 0 && (
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto mb-4 p-2 rounded-xl bg-surface-container-low border border-outline-variant">
            {previewPlayers.map((p) => (
              <span
                key={p.id}
                className="text-[11px] px-2 py-0.5 rounded-md bg-surface-container-high border border-outline-variant text-text-secondary"
              >
                {formatRosterPlayerLabel(p)}
              </span>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl bg-surface-container-high text-text-secondary text-xs font-medium border border-outline-variant cursor-pointer"
          >
            {isPt ? "Cancelar" : "Cancel"}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex-1 py-2.5 px-4 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving
              ? isPt ? "A guardar..." : "Saving..."
              : isPt ? "Guardar Plantel" : "Save Roster"}
          </button>
        </div>
      </div>
    </div>
  );
}
