"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation } from "@/lib/i18n";

export type ReportEntityType = "match" | "tournament" | "user";
export type ReportReason =
  | "spam"
  | "inappropriate_name"
  | "harassment"
  | "impersonation"
  | "other";

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: ReportEntityType;
  entityId: string;
  entityLabel?: string;
}

const REASONS: { value: ReportReason; en: string; pt: string }[] = [
  { value: "inappropriate_name", en: "Inappropriate name or content", pt: "Nome ou conteúdo impróprio" },
  { value: "spam", en: "Spam or fake event", pt: "Spam ou evento falso" },
  { value: "harassment", en: "Harassment or abuse", pt: "Assédio ou abuso" },
  { value: "impersonation", en: "Impersonation", pt: "Usurpação de identidade" },
  { value: "other", en: "Other", pt: "Outro" },
];

export default function ReportModal({
  isOpen,
  onClose,
  entityType,
  entityId,
  entityLabel,
}: ReportModalProps) {
  const { user, supabase } = useAuth();
  const { locale } = useTranslation();
  const isPt = locale === "pt";

  const [reason, setReason] = useState<ReportReason>("inappropriate_name");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error(isPt ? "Inicie sessão para denunciar." : "Please sign in to submit a report.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.functions.invoke("report-content", {
        body: {
          entityType,
          entityId,
          reason,
          details: details.trim() || undefined,
        },
      });

      if (error) {
        let message = error.message;
        try {
          const body = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
          if (body?.error) message = body.error;
        } catch {
          // keep default message
        }
        toast.error(message);
        return;
      }

      toast.success(
        isPt ? "Denúncia enviada. Obrigado!" : "Report submitted. Thank you!"
      );
      setDetails("");
      onClose();
    } catch (err: any) {
      toast.error(err?.message || (isPt ? "Erro ao enviar denúncia." : "Failed to submit report."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-surface-container border border-outline-variant rounded-2xl p-6 shadow-2xl text-text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-medium text-text-primary tracking-tight">
              {isPt ? "Denunciar conteúdo" : "Report content"}
            </h2>
            {entityLabel && (
              <p className="text-xs text-text-muted mt-1 truncate">{entityLabel}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-text-muted hover:text-text-primary transition-colors p-1.5 -m-1.5 rounded-lg hover:bg-surface-container-high cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px] leading-none">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 mt-5">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-text-secondary">
              {isPt ? "Motivo" : "Reason"}
            </label>
            <div className="space-y-2" role="radiogroup" aria-label={isPt ? "Motivo" : "Reason"}>
              {REASONS.map((r) => {
                const selected = reason === r.value;
                return (
                  <button
                    key={r.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setReason(r.value)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                      selected
                        ? "bg-surface-container-high border-outline text-text-primary font-medium"
                        : "bg-surface-container-low/60 border-outline-variant text-text-secondary hover:text-text-primary hover:border-outline-variant/80"
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        selected ? "border-text-primary" : "border-text-muted/60"
                      }`}
                    >
                      {selected && <span className="w-1.5 h-1.5 rounded-full bg-text-primary" />}
                    </span>
                    <span className="flex-1">{isPt ? r.pt : r.en}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-text-secondary">
                {isPt ? "Detalhes" : "Details"}
              </label>
              <span className="text-[11px] font-mono tabular-nums text-text-muted">
                {details.length}/500
              </span>
            </div>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={isPt ? "Adicionar contexto opcional" : "Add optional context"}
              className="w-full bg-surface-container-low/60 border border-outline-variant rounded-lg p-3 text-xs text-text-primary placeholder:text-text-muted/60 outline-none focus:border-outline transition-colors resize-none"
            />
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 px-4 rounded-lg bg-transparent hover:bg-surface-container-high text-text-secondary text-xs font-medium border border-outline-variant transition-colors cursor-pointer"
            >
              {isPt ? "Cancelar" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 h-10 px-4 rounded-lg bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? isPt ? "A enviar..." : "Submitting..."
                : isPt ? "Enviar denúncia" : "Submit report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
