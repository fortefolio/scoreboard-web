"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { SUPPORTED_SPORTS } from "@/lib/sports";
import { getSportTranslation, useTranslation } from "@/lib/i18n";
import SelectField from "@/components/SelectField";
import {
  formatSavedTeamPlayersText,
  parseSavedTeamPlayersText,
  type SavedTeam,
} from "@/lib/rosters/savedTeams";

interface SavedTeamsModalProps {
  isOpen: boolean;
  onClose: () => void;
  supabase: SupabaseClient;
  userId: string;
  onTeamsUpdated?: (teams: SavedTeam[]) => void;
}

export default function SavedTeamsModal({
  isOpen,
  onClose,
  supabase,
  userId,
  onTeamsUpdated,
}: SavedTeamsModalProps) {
  const { t, locale } = useTranslation();
  const isPt = locale === "pt";

  const [teams, setTeams] = useState<SavedTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [sportType, setSportType] = useState("");
  const [playersText, setPlayersText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadTeams = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("saved_teams")
        .select("*")
        .eq("owner_id", userId)
        .order("updated_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        const normalized = data as SavedTeam[];
        setTeams(normalized);
        onTeamsUpdated?.(normalized);
      }
    } finally {
      setLoading(false);
    }
  }, [supabase, userId, onTeamsUpdated]);

  useEffect(() => {
    if (isOpen) {
      loadTeams();
    }
  }, [isOpen, loadTeams]);

  const resetEditor = () => {
    setEditingId(null);
    setName("");
    setSportType("");
    setPlayersText("");
  };

  const handleEdit = (team: SavedTeam) => {
    setEditingId(team.id);
    setName(team.name);
    setSportType(team.sport_type || "");
    setPlayersText(formatSavedTeamPlayersText(team.players || []));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error(isPt ? "Introduz o nome da equipa." : "Please enter a team name.");
      return;
    }

    const players = parseSavedTeamPlayersText(playersText);
    setSaving(true);
    try {
      if (editingId) {
        const { error } = await supabase
          .from("saved_teams")
          .update({
            name: trimmed,
            sport_type: sportType || null,
            players,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingId)
          .eq("owner_id", userId);
        if (error) throw error;
        toast.success(isPt ? "Equipa atualizada!" : "Team updated!");
      } else {
        const { error } = await supabase.from("saved_teams").insert({
          owner_id: userId,
          name: trimmed,
          sport_type: sportType || null,
          players,
        });
        if (error) throw error;
        toast.success(isPt ? "Equipa guardada!" : "Team saved!");
      }

      resetEditor();
      await loadTeams();
    } catch (err: any) {
      toast.error(err?.message || (isPt ? "Erro ao guardar equipa." : "Failed to save team."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase
      .from("saved_teams")
      .delete()
      .eq("id", id)
      .eq("owner_id", userId);

    if (error) {
      toast.error(error.message);
      return;
    }
    if (editingId === id) resetEditor();
    toast.success(isPt ? "Equipa eliminada." : "Team deleted.");
    await loadTeams();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface-container rounded-2xl border border-outline-variant w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant">
          <div>
            <h2 className="text-base font-semibold text-text-primary">
              {isPt ? "Equipas Guardadas" : "Saved Teams & Rosters"}
            </h2>
            <p className="text-[11px] text-text-muted">
              {isPt
                ? "Reutiliza equipas e plantéis ao criar jogos ou torneios."
                : "Reuse team names and rosters when creating matches or tournaments."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetEditor();
              onClose();
            }}
            className="text-text-muted hover:text-text-primary p-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {/* Create / Edit Form */}
          <form
            onSubmit={handleSave}
            className="p-4 rounded-xl bg-surface-container-low border border-outline-variant space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-primary">
                {editingId
                  ? isPt ? "Editar Equipa" : "Edit Team"
                  : isPt ? "Nova Equipa" : "New Saved Team"}
              </span>
              {editingId && (
                <button
                  type="button"
                  onClick={resetEditor}
                  className="text-[11px] text-text-muted hover:text-text-primary cursor-pointer"
                >
                  {isPt ? "Cancelar edição" : "Cancel edit"}
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isPt ? "Nome da equipa (ex. SL Benfica)" : "Team name (e.g. Lisbon Lions)"}
                className="w-full px-3 py-2 bg-surface-container-high rounded-lg border border-outline-variant text-xs text-text-primary outline-none focus:border-outline-focus"
              />
              <SelectField
                value={sportType}
                onChange={setSportType}
                options={[
                  { value: "", label: isPt ? "Qualquer Modalidade" : "Any Sport" },
                  ...SUPPORTED_SPORTS.map((s) => ({
                    value: s.value,
                    label: getSportTranslation(s.value, t),
                  })),
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] text-text-muted mb-1">
                {isPt
                  ? "Jogadores (1 por linha, ex: '10, João Neves' ou 'Diogo Costa')"
                  : "Players (1 per line, e.g. '10, John Doe' or 'Jane Smith')"}
              </label>
              <textarea
                rows={4}
                value={playersText}
                onChange={(e) => setPlayersText(e.target.value)}
                placeholder={"10, João Neves\n27, Rafa Silva\nDiogo Costa"}
                className="w-full px-3 py-2 bg-surface-container-high rounded-lg border border-outline-variant text-xs text-text-primary font-mono outline-none focus:border-outline-focus resize-y"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-medium transition-colors cursor-pointer disabled:opacity-40"
              >
                {saving
                  ? isPt ? "A guardar..." : "Saving..."
                  : editingId
                  ? isPt ? "Atualizar Equipa" : "Update Team"
                  : isPt ? "Guardar Equipa" : "Save Team"}
              </button>
            </div>
          </form>

          {/* Saved Teams List */}
          <div>
            <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2.5">
              {isPt ? "As Tuas Equipas" : "Your Saved Teams"} ({teams.length})
            </h3>

            {loading ? (
              <div className="py-6 text-center text-xs text-text-muted">Loading...</div>
            ) : teams.length === 0 ? (
              <div className="py-8 text-center text-xs text-text-muted border border-dashed border-outline-variant rounded-xl">
                {isPt ? "Ainda não tens equipas guardadas." : "No saved teams yet."}
              </div>
            ) : (
              <div className="divide-y divide-outline-variant border border-outline-variant rounded-xl overflow-hidden bg-surface-container-low">
                {teams.map((team) => (
                  <div key={team.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-text-primary truncate">
                          {team.name}
                        </span>
                        {team.sport_type && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-surface-container-high border border-outline-variant text-text-muted">
                            {getSportTranslation(team.sport_type, t)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-text-muted mt-0.5">
                        {team.players?.length || 0}{" "}
                        {isPt ? "jogadores" : team.players?.length === 1 ? "player" : "players"}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEdit(team)}
                        className="px-2.5 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-[11px] text-text-primary cursor-pointer"
                      >
                        {isPt ? "Editar" : "Edit"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(team.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-error/10 hover:bg-error/20 border border-error/30 text-[11px] text-error cursor-pointer"
                      >
                        {isPt ? "Eliminar" : "Delete"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
