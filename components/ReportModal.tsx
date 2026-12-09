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
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 text-text-muted hover:text-text-primary transition-colors p-1.5 rounded-lg hover:bg-surface-container-high cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">close</span>
        </button>

        <h2 className="text-base font-semibold text-text-primary tracking-tight pr-6">
          {isPt ? "Denunciar Conteúdo" : "Report Content"}
        </h2>
        {entityLabel && (
          <p className="text-xs text-text-muted mt-1 truncate">{entityLabel}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-text-secondary">
              {isPt ? "Motivo" : "Reason"}
            </label>
            <div className="space-y-1.5">
              {REASONS.map((r) => (
                <label
                  key={r.value}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                    reason === r.value
                      ? "bg-surface-container-high border-outline text-text-primary"
                      : "bg-surface-container-low border-outline-variant text-text-secondary hover:text-text-primary"
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="accent-white"
                  />
                  <span>{isPt ? r.pt : r.en}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              {isPt ? "Detalhes (opcional)" : "Details (optional)"}
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={isPt ? "Descreva o problema..." : "Describe the issue..."}
              className="w-full bg-surface-container-high border border-outline-variant rounded-xl p-3 text-xs text-text-primary placeholder:text-text-muted/60 outline-none focus:border-outline resize-none"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-text-secondary text-xs font-medium border border-outline-variant transition-colors cursor-pointer"
            >
              {isPt ? "Cancelar" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? isPt ? "A enviar..." : "Submitting..."
                : isPt ? "Enviar Denúncia" : "Submit Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
