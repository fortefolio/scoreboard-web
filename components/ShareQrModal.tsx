"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { useTranslation } from "@/lib/i18n";

interface ShareQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  title: string;
  onNativeShare?: () => void;
}

export default function ShareQrModal({
  isOpen,
  onClose,
  url,
  title,
  onNativeShare,
}: ShareQrModalProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !url) return;
    let active = true;
    QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      color: {
        dark: "#0b0d14",
        light: "#ffffff",
      },
    })
      .then((generated) => {
        if (active) setDataUrl(generated);
      })
      .catch((err) => {
        console.error("QR generation failed:", err);
      });
    return () => {
      active = false;
    };
  }, [isOpen, url]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(isPt ? "Ligação copiada!" : "Link copied to clipboard!");
    } catch {
      toast.error(isPt ? "Erro ao copiar ligação" : "Failed to copy link");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm bg-surface-container border border-outline-variant rounded-2xl p-6 shadow-2xl text-text-primary text-center"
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

        <h2 className="text-base font-semibold text-text-primary tracking-tight pr-6 pl-6 line-clamp-2 leading-snug">
          {title}
        </h2>
        <p className="text-xs text-text-muted mt-1 mb-5">
          {isPt
            ? "Aponte a câmara para abrir em direto"
            : "Scan with any phone camera to open live"}
        </p>

        <div className="mx-auto w-56 h-56 rounded-2xl bg-white p-3 flex items-center justify-center shadow-inner mb-5">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={`QR code for ${title}`}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-6 h-6 border-2 border-neutral-300 border-t-neutral-900 rounded-full animate-spin" />
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 py-2.5 px-4 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-text-primary text-xs font-medium border border-outline-variant transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">content_copy</span>
            <span>{isPt ? "Copiar" : "Copy Link"}</span>
          </button>

          {onNativeShare && (
            <button
              type="button"
              onClick={onNativeShare}
              className="flex-1 py-2.5 px-4 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">share</span>
              <span>{isPt ? "Partilhar" : "Share"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
