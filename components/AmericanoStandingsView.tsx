"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useTranslation } from "@/lib/i18n";
import { toast } from "sonner";
import { computeIndividualStandings, type IndividualStanding } from "@/lib/tournaments/americano";

interface AmericanoStandingsViewProps {
  tournamentId: string;
  formatType: "americano" | "mexicano";
  isOrganizer?: boolean;
  onRoundGenerated?: () => void;
}

export default function AmericanoStandingsView({
  tournamentId,
  formatType,
  isOrganizer = false,
  onRoundGenerated,
}: AmericanoStandingsViewProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";
  const [standings, setStandings] = useState<IndividualStanding[]>([]);
  const [currentRound, setCurrentRound] = useState(0);
  const [canGenerateNext, setCanGenerateNext] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    const [{ data: participants }, { data: matches }] = await Promise.all([
      supabase
        .from("tournament_participants")
        .select("id, name")
        .eq("tournament_id", tournamentId),
      supabase
        .from("matches")
        .select("id, round_number, status, participants, scores")
        .eq("tournament_id", tournamentId),
    ]);

    const matchList = matches || [];
    setStandings(computeIndividualStandings(participants || [], matchList));

    const maxRound = matchList.reduce(
      (max: number, m: any) => Math.max(max, Number(m.round_number || 0)),
      0
    );
    setCurrentRound(maxRound);

    if (formatType === "mexicano" && maxRound > 0) {
      const roundMatches = matchList.filter((m: any) => Number(m.round_number) === maxRound);
      setCanGenerateNext(
        roundMatches.length > 0 && roundMatches.every((m: any) => m.status === "completed")
      );
    } else {
      setCanGenerateNext(false);
    }
    setLoading(false);
  }, [tournamentId, formatType]);

  useEffect(() => {
    loadData();
    const channel = supabase
      .channel(`americano-standings-${tournamentId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matches", filter: `tournament_id=eq.${tournamentId}` },
        () => loadData()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tournamentId, loadData]);

  const handleGenerateNextRound = async () => {
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-mexicano-round", {
        body: { tournament_id: tournamentId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(
        isPt
          ? `Ronda ${data.round_number} gerada com sucesso!`
          : `Round ${data.round_number} generated!`
      );
      await loadData();
      onRoundGenerated?.();
    } catch (err: any) {
      toast.error(err?.message || (isPt ? "Erro ao gerar ronda." : "Failed to generate round."));
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-surface-container border border-outline-variant rounded-2xl p-8 text-center text-xs text-text-muted">
        {isPt ? "A carregar classificação..." : "Loading standings..."}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container border border-outline-variant rounded-2xl px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            {formatType === "mexicano" ? "Padel Mexicano" : "Padel Americano"}
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            {isPt
              ? "Classificação individual por pontos acumulados"
              : "Individual leaderboard by total points won"}
          </p>
        </div>

        {isOrganizer && formatType === "mexicano" && currentRound > 0 && (
          <button
            type="button"
            onClick={handleGenerateNextRound}
            disabled={!canGenerateNext || generating}
            className="px-4 py-2 rounded-lg bg-text-primary text-surface-container-lowest text-xs font-medium hover:bg-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">shuffle</span>
            {generating
              ? isPt
                ? "A gerar..."
                : "Generating..."
              : isPt
              ? `Gerar Ronda ${currentRound + 1}`
              : `Generate Round ${currentRound + 1}`}
          </button>
        )}
      </div>

      <div className="bg-surface-container border border-outline-variant rounded-2xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-outline-variant text-[11px] uppercase tracking-wider text-text-muted bg-surface-container-low">
              <th className="py-3 px-4 w-12">#</th>
              <th className="py-3 px-4">{isPt ? "Jogador" : "Player"}</th>
              <th className="py-3 px-3 text-center">{isPt ? "J" : "P"}</th>
              <th className="py-3 px-3 text-center">{isPt ? "V" : "W"}</th>
              <th className="py-3 px-3 text-center">+/-</th>
              <th className="py-3 px-4 text-right">{isPt ? "Pts" : "Pts"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/60 text-xs">
            {standings.map((row, idx) => (
              <tr key={row.key} className="hover:bg-surface-container-high/40 transition-colors">
                <td className="py-3 px-4 font-mono text-text-muted">{idx + 1}</td>
                <td className="py-3 px-4 font-medium text-text-primary">{row.name}</td>
                <td className="py-3 px-3 text-center font-mono tabular-nums text-text-secondary">
                  {row.played}
                </td>
                <td className="py-3 px-3 text-center font-mono tabular-nums text-text-secondary">
                  {row.wins}
                </td>
                <td className="py-3 px-3 text-center font-mono tabular-nums text-text-secondary">
                  {row.diff > 0 ? `+${row.diff}` : row.diff}
                </td>
                <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-text-primary">
                  {row.points}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
