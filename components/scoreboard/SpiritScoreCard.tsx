"use client";

import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useTranslation } from "@/lib/i18n";

export interface TeamSpiritScores {
  rules: number;
  fouls: number;
  fair: number;
  attitude: number;
  communication: number;
}

export interface MatchSpiritData {
  home?: Partial<TeamSpiritScores>;
  away?: Partial<TeamSpiritScores>;
}

const SPIRIT_CATEGORIES: Array<{
  key: keyof TeamSpiritScores;
  en: string;
  pt: string;
}> = [
  { key: "rules", en: "Rules Knowledge", pt: "Conhecimento das Regras" },
  { key: "fouls", en: "Fouls & Contact", pt: "Faltas e Contacto" },
  { key: "fair", en: "Fair-Mindedness", pt: "Desportivismo" },
  { key: "attitude", en: "Positive Attitude", pt: "Atitude Positiva" },
  { key: "communication", en: "Communication", pt: "Comunicação" },
];

const DEFAULT_TEAM_SPIRIT: TeamSpiritScores = {
  rules: 2,
  fouls: 2,
  fair: 2,
  attitude: 2,
  communication: 2,
};

function normalizeSpirit(raw?: Partial<TeamSpiritScores>): TeamSpiritScores {
  const clamp = (val: unknown) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 2;
    return Math.min(4, Math.max(0, Math.round(n)));
  };
  return {
    rules: clamp(raw?.rules),
    fouls: clamp(raw?.fouls),
    fair: clamp(raw?.fair),
    attitude: clamp(raw?.attitude),
    communication: clamp(raw?.communication),
  };
}

function totalSpirit(s: TeamSpiritScores): number {
  return s.rules + s.fouls + s.fair + s.attitude + s.communication;
}

interface SpiritScoreCardProps {
  matchId: string;
  matchScores: Record<string, any> | null | undefined;
  teamNames: [string, string];
  canEdit: boolean;
  onSaved?: (nextScores: Record<string, any>) => void;
}

export default function SpiritScoreCard({
  matchId,
  matchScores,
  teamNames,
  canEdit,
  onSaved,
}: SpiritScoreCardProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";

  const initialSpirit = (matchScores?.spirit || {}) as MatchSpiritData;
  const [homeSpirit, setHomeSpirit] = useState<TeamSpiritScores>(() =>
    normalizeSpirit(initialSpirit.home)
  );
  const [awaySpirit, setAwaySpirit] = useState<TeamSpiritScores>(() =>
    normalizeSpirit(initialSpirit.away)
  );
  const [activeSide, setActiveSide] = useState<"home" | "away">("home");
  const [saving, setSaving] = useState(false);

  const hasSavedSpirit = Boolean(matchScores?.spirit?.home || matchScores?.spirit?.away);
  if (!canEdit && !hasSavedSpirit) return null;

  const current = activeSide === "home" ? homeSpirit : awaySpirit;
  const setScore = (key: keyof TeamSpiritScores, value: number) => {
    if (!canEdit) return;
    if (activeSide === "home") {
      setHomeSpirit((prev) => ({ ...prev, [key]: value }));
    } else {
      setAwaySpirit((prev) => ({ ...prev, [key]: value }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const nextScores = {
        ...(matchScores || {}),
        spirit: {
          home: homeSpirit,
          away: awaySpirit,
        },
      };
      const { error } = await supabase
        .from("matches")
        .update({
          scores: nextScores,
          updated_at: new Date().toISOString(),
        })
        .eq("id", matchId);
      if (error) {
        toast.error(error.message || (isPt ? "Erro ao guardar." : "Failed to save spirit score."));
        return;
      }
      onSaved?.(nextScores);
      toast.success(isPt ? "Spirit of the Game guardado!" : "Spirit of the Game saved!");
    } finally {
      setSaving(false);
    }
  };

  const homeTotal = totalSpirit(homeSpirit);
  const awayTotal = totalSpirit(awaySpirit);

  return (
    <div className="bg-surface-container border border-outline-variant rounded-2xl p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            Spirit of the Game
          </h3>
          <p className="text-[11px] text-text-muted mt-0.5">
            {isPt
              ? "Classificação pós-jogo (0–4 por categoria · máx. 20)"
              : "Post-match rating (0–4 per category · max 20)"}
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs tabular-nums shrink-0">
          <span className="px-2 py-0.5 rounded-md bg-surface-container-high border border-outline-variant text-text-primary">
            {homeTotal}/20
          </span>
          <span className="text-text-muted">·</span>
          <span className="px-2 py-0.5 rounded-md bg-surface-container-high border border-outline-variant text-text-primary">
            {awayTotal}/20
          </span>
        </div>
      </div>

      {/* Team Tabs */}
      <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant mb-2">
        {(["home", "away"] as const).map((side, idx) => (
          <button
            key={side}
            type="button"
            onClick={() => setActiveSide(side)}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-medium truncate transition-colors cursor-pointer ${
              activeSide === side
                ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            {teamNames[idx]} ({side === "home" ? homeTotal : awayTotal})
          </button>
        ))}
      </div>

      <p className="text-[11px] text-text-muted mb-2.5">
        {isPt
          ? `Classificação para ${teamNames[activeSide === "home" ? 0 : 1]} (atribuída por ${teamNames[activeSide === "home" ? 1 : 0]})`
          : `Rating for ${teamNames[activeSide === "home" ? 0 : 1]} (given by ${teamNames[activeSide === "home" ? 1 : 0]})`}
      </p>

      <div className="space-y-2">
        {SPIRIT_CATEGORIES.map((cat) => (
          <div
            key={cat.key}
            className="flex items-center justify-between gap-3 py-1.5 border-b border-outline-variant/40 last:border-b-0"
          >
            <span className="text-xs text-text-secondary truncate">
              {isPt ? cat.pt : cat.en}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {[0, 1, 2, 3, 4].map((val) => {
                const selected = current[cat.key] === val;
                return (
                  <button
                    key={val}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setScore(cat.key, val)}
                    className={`w-7 h-7 rounded-md text-xs font-mono tabular-nums border transition-colors ${
                      canEdit ? "cursor-pointer" : "cursor-default"
                    } ${
                      selected
                        ? "bg-text-primary text-surface-container-lowest border-text-primary font-semibold"
                        : "bg-surface-container-low border-outline-variant text-text-muted hover:text-text-primary"
                    }`}
                    aria-label={`${cat.en}: ${val}`}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {canEdit && (
        <div className="flex justify-end mt-3 pt-3 border-t border-outline-variant/60">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving
              ? isPt ? "A guardar..." : "Saving..."
              : isPt ? "Guardar Spirit" : "Save Spirit"}
          </button>
        </div>
      )}
    </div>
  );
}
