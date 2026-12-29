"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "@/lib/i18n/LanguageContext";
import { buildOverlayUrl } from "@/lib/overlay/branding";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const ALLOWED_LOGO_TYPES = new Set(["image/png", "image/webp", "image/jpeg"]);
const MAX_LOGO_BYTES = 512 * 1024;
const MAX_LOGO_DIM = 512;

async function prepareLogoBlob(file: File): Promise<{ blob: Blob; ext: string; mime: string }> {
  if (typeof createImageBitmap !== "function") {
    const ext = file.type === "image/webp" ? "webp" : file.type === "image/jpeg" ? "jpg" : "png";
    return { blob: file, ext, mime: file.type };
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_LOGO_DIM / Math.max(bitmap.width, bitmap.height));
  const targetW = Math.max(1, Math.round(bitmap.width * scale));
  const targetH = Math.max(1, Math.round(bitmap.height * scale));

  if (scale === 1 && file.size <= MAX_LOGO_BYTES) {
    bitmap.close();
    const ext = file.type === "image/webp" ? "webp" : file.type === "image/jpeg" ? "jpg" : "png";
    return { blob: file, ext, mime: file.type };
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas unavailable");
  }
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();

  const outMime = "image/webp";
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), outMime, 0.88)
  );
  if (!blob) throw new Error("Failed to compress image");
  return { blob, ext: "webp", mime: outMime };
}

interface StreamOverlayModalProps {
  isOpen: boolean;
  onClose: () => void;
  matchId: string;
}

const ACCENT_PRESETS = ["#ffffff", "#10b981", "#3b82f6", "#f59e0b", "#ef4444"];

export default function StreamOverlayModal({ isOpen, onClose, matchId }: StreamOverlayModalProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [position, setPosition] = useState<"top" | "bottom">("top");
  const [scale, setScale] = useState<"sm" | "md" | "lg">("md");
  const [accentColor, setAccentColor] = useState("");
  const [sponsorText, setSponsorText] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [showBrand, setShowBrand] = useState(true);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const overlayUrl = buildOverlayUrl(origin, matchId, {
    position,
    scale,
    accentColor,
    sponsorText,
    logoUrl,
    showBrand,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(overlayUrl);
      setCopied(true);
      toast.success(t("match.streamOverlayCopied"));
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(t("streamOverlay.copyFailed"));
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_LOGO_TYPES.has(file.type)) {
      toast.error(t("streamOverlay.invalidImageType"));
      return;
    }

    setUploadingLogo(true);
    try {
      const { blob, ext, mime } = await prepareLogoBlob(file);
      if (blob.size > MAX_LOGO_BYTES) {
        toast.error(t("streamOverlay.imageTooLarge"));
        return;
      }

      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) {
        toast.error(t("streamOverlay.signInToUpload"));
        return;
      }

      const filePath = `${userData.user.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("overlay-assets")
        .upload(filePath, blob, { contentType: mime, upsert: true });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from("overlay-assets")
        .getPublicUrl(filePath);

      setLogoUrl(publicData.publicUrl);
      toast.success(t("streamOverlay.logoUploaded"));
    } catch (err: any) {
      toast.error(err?.message || t("streamOverlay.logoUploadFailed"));
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div 
        className="relative w-full max-w-lg bg-surface-container border border-outline-variant rounded-2xl p-6 sm:p-7 shadow-2xl text-text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-5 right-5 text-text-muted hover:text-text-primary transition-colors p-1.5 rounded-lg hover:bg-surface-container-high cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg leading-none">close</span>
        </button>

        {/* Header */}
        <div className="mb-6">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-surface-container-high text-text-secondary border border-outline-variant mb-2.5">
            <span className="material-symbols-outlined text-[13px] leading-none text-text-muted">sensors</span>
            <span>OBS & vMix</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold text-text-primary tracking-tight">
            {t("match.streamOverlayTitle")}
          </h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed">
            {t("match.streamOverlayDesc")}
          </p>
        </div>

        {/* Settings: Position & Size */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <div>
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">
              {t("streamOverlay.screenPosition")}
            </label>
            <div className="flex bg-surface-container-low p-0.5 rounded-lg border border-outline-variant">
              <button
                type="button"
                onClick={() => setPosition("top")}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  position === "top"
                    ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {t("streamOverlay.top")}
              </button>
              <button
                type="button"
                onClick={() => setPosition("bottom")}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  position === "bottom"
                    ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {t("streamOverlay.bottom")}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">
              {t("streamOverlay.sizeScale")}
            </label>
            <div className="flex bg-surface-container-low p-0.5 rounded-lg border border-outline-variant">
              <button
                type="button"
                onClick={() => setScale("sm")}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  scale === "sm"
                    ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                SM
              </button>
              <button
                type="button"
                onClick={() => setScale("md")}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  scale === "md"
                    ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                MD
              </button>
              <button
                type="button"
                onClick={() => setScale("lg")}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  scale === "lg"
                    ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                LG
              </button>
            </div>
          </div>
        </div>

        {/* Custom Club / Sponsor Branding */}
        <div className="space-y-3 mb-5 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">
              {t("streamOverlay.brandingHeading")}
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={showBrand}
                onChange={(e) => setShowBrand(e.target.checked)}
                className="rounded border-outline-variant"
              />
              <span>{t("streamOverlay.scoreboardBadge")}</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              maxLength={40}
              value={sponsorText}
              onChange={(e) => setSponsorText(e.target.value)}
              placeholder={t("streamOverlay.sponsorPlaceholder")}
              className="bg-surface-container-high border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted/60 outline-none focus:border-outline"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="Logo URL (https://...)"
                className="flex-1 min-w-0 bg-surface-container-high border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted/60 outline-none focus:border-outline"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp,image/jpeg"
                onChange={handleLogoFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingLogo}
                title={t("streamOverlay.uploadLogoTitle")}
                className="px-2.5 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-[11px] font-medium text-text-primary transition-colors cursor-pointer disabled:opacity-40 shrink-0"
              >
                {uploadingLogo ? "..." : t("streamOverlay.upload")}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-text-muted">
              {t("streamOverlay.accent")}
            </span>
            <div className="flex items-center gap-1.5">
              {ACCENT_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentColor(accentColor === hex ? "" : hex)}
                  aria-label={`Accent ${hex}`}
                  className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                    accentColor === hex ? "scale-110 border-white ring-1 ring-white" : "border-outline-variant"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <input
              type="text"
              maxLength={7}
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              placeholder="#10b981"
              className="w-20 ml-auto bg-surface-container-high border border-outline-variant rounded-md px-2 py-1 text-[11px] font-mono text-text-primary placeholder:text-text-muted/60 outline-none"
            />
          </div>
        </div>

        {/* URL Box & Copy Button */}
        <div className="mb-5">
          <label className="block text-[11px] font-medium text-text-muted mb-1.5">
            {t("streamOverlay.browserSourceUrl")}
          </label>
          <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant rounded-lg p-1.5 pl-3">
            <input
              type="text"
              readOnly
              value={overlayUrl}
              className="bg-transparent flex-1 text-xs text-text-secondary font-mono outline-none truncate"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 py-1.5 bg-text-primary hover:bg-white text-surface-container-lowest text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <span className="material-symbols-outlined text-[15px] leading-none">check</span>
                  <span>{t("streamOverlay.copied")}</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[15px] leading-none">content_copy</span>
                  <span>{t("streamOverlay.copy")}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Instructions */}
        <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 mb-6 text-xs text-text-secondary space-y-2">
          <p className="font-medium text-text-primary flex items-center gap-1.5">
            <span className="material-symbols-outlined text-sm text-text-muted leading-none">info</span>
            <span>{t("streamOverlay.obsSetupTitle")}</span>
          </p>
          <ol className="list-decimal pl-4 space-y-1.5 text-text-muted text-[11px] leading-relaxed">
            <li>{t("streamOverlay.obsStep1")}</li>
            <li>{t("streamOverlay.obsStep2")}</li>
            <li>{t("streamOverlay.obsStep3")}</li>
            <li>{t("streamOverlay.obsStep4")}</li>
          </ol>
        </div>

        {/* Bottom Actions */}
        <div className="flex gap-3">
          <a
            href={overlayUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 py-2.5 px-4 bg-surface-container-high hover:bg-surface-container-highest text-text-primary text-center text-xs font-medium rounded-lg transition-colors cursor-pointer border border-outline-variant"
          >
            {t("streamOverlay.openPreview")}
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-transparent hover:bg-surface-container-high text-text-secondary text-xs font-medium rounded-lg transition-colors cursor-pointer border border-outline-variant"
          >
            {t("streamOverlay.close")}
          </button>
        </div>
      </div>
    </div>
  );
}
