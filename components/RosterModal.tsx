"use client";

import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation } from "@/lib/i18n";
import {
  formatRosterPlayerLabel,
  parseBulkRosterText,
  serializeRosterPlayers,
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
  const [drafts, setDrafts] = useState<[string, string]>(["", ""]);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initialRostersRef = useRef(initialRosters);
  initialRostersRef.current = initialRosters;

  useEffect(() => {
    if (!isOpen) return;
    const [home, away] = initialRostersRef.current;
    setDrafts([
      serializeRosterPlayers(home || []),
      serializeRosterPlayers(away || []),
    ]);
  }, [isOpen]);

  if (!isOpen) return null;

  const bulkText = drafts[activeTeam];
  const setBulkText = (next: string) => {
    setDrafts((prev) =>
      activeTeam === 0 ? [next, prev[1]] : [prev[0], next]
    );
  };

  const previewPlayers = parseBulkRosterText(bulkText);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const targetTeam = activeTeam;
    const input = e.target;
    const file = input.files?.[0];
    if (!file) {
      input.value = "";
      return;
    }
    if (file.size > 100 * 1024) {
      input.value = "";
      toast.error(
        isPt
          ? "Ficheiro demasiado grande (máx. 100 KB)."
          : "File too large (max 100 KB)."
      );
      return;
    }
    try {
      const content = (await file.text()).replace(/^\uFEFF/, "");
      setDrafts((prev) =>
        targetTeam === 0 ? [content, prev[1]] : [prev[0], content]
      );
    } catch {
      toast.error(isPt ? "Não foi possível ler o ficheiro." : "Could not read file.");
    } finally {
      input.value = "";
    }
  };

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
            ? "Cole uma lista, tabela Excel/Sheets ou importe .csv/.txt (ex: 10 João Silva). Não inclua emails ou telefones."
            : "Paste a list, Excel/Sheets columns, or import .csv/.txt (e.g. 10 João Silva). Do not include emails or phone numbers."}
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
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            onChange={handleFileImport}
            className="hidden"
            aria-label={isPt ? "Importar CSV ou TXT" : "Import CSV or TXT"}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-text-secondary hover:text-text-primary border border-outline-variant text-[11px] font-medium transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">upload_file</span>
            {isPt ? "Importar .csv / .txt" : "Import .csv / .txt"}
          </button>
        </div>

        {previewPlayers.length > 0 && (
          <div className="max-h-36 overflow-y-auto mb-4 rounded-xl bg-surface-container-low border border-outline-variant divide-y divide-outline-variant">
            {previewPlayers.map((p, idx) => {
              const isSub = p.role === "sub";
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 font-mono tabular-nums text-[11px] text-text-muted shrink-0">
                      {p.number !== undefined ? `#${p.number}` : "–"}
                    </span>
                    <span className="text-text-primary truncate">{p.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = previewPlayers.map((item, i) =>
                        i === idx
                          ? { ...item, role: (isSub ? "starter" : "sub") as "starter" | "sub" }
                          : item
                      );
                      setBulkText(serializeRosterPlayers(updated));
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer shrink-0 ${
                      isSub
                        ? "bg-surface-container-high border-outline-variant text-text-muted"
                        : "bg-surface-container border-outline text-text-primary"
                    }`}
                  >
                    {isSub ? (isPt ? "Suplente" : "Sub") : (isPt ? "Titular" : "Starter")}
                  </button>
                </div>
              );
            })}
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
