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
  const { t } = useTranslation();

  if (!isOpen) return null;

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
              ? t("proUpgrade.alreadyProTitle")
              : t("proUpgrade.hostTitle")}
          </h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-md mx-auto">
            {isAlreadyPro
              ? t("proUpgrade.alreadyProDesc")
              : t("proUpgrade.subtitle")}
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
