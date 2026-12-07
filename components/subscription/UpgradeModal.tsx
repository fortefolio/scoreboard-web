"use client";

import { useTranslation } from "@/lib/i18n/LanguageContext";
import { ProPlanContent } from "./ProPlanContent";

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  isAlreadyPro?: boolean;
  source?: string;
}

export default function UpgradeModal({ isOpen, onClose, onSuccess, isAlreadyPro = false }: UpgradeModalProps) {
  const { locale } = useTranslation();

  if (!isOpen) return null;

  const isPt = locale === "pt";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-surface-container border border-outline-variant rounded-2xl p-6 sm:p-7 shadow-2xl text-text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-5 right-5 text-text-muted hover:text-text-primary transition-colors p-1.5 rounded-lg hover:bg-surface-container-high cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">close</span>
        </button>

        <div className="text-center mb-6 pr-6 pl-6">
          <h2 className="text-xl sm:text-2xl font-semibold text-text-primary tracking-tight">
            {isAlreadyPro
              ? isPt ? "O seu Plano Pro está Ativo" : "You Are On The Pro Plan"
              : isPt ? "Crie e Faça a Gestão dos Seus Torneios" : "Host & Manage Your Tournaments"}
          </h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-md mx-auto">
            {isAlreadyPro
              ? isPt
                ? "A sua conta já tem todas as funcionalidades Pro desbloqueadas."
                : "Your account currently has full access to all Pro Organizer features."
              : isPt
                ? "Desbloqueie ferramentas de gestão, escalonamento e partilha para os seus eventos desportivos."
                : "Unlock full tournament brackets, group stages, referee delegation, and broadcast overlays."}
          </p>
        </div>

        <ProPlanContent
          isAlreadyPro={isAlreadyPro}
          onSuccess={onSuccess}
          onDone={onClose}
        />
      </div>
    </div>
  );
}
