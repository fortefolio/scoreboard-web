"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";

interface TwoFactorCardProps {
  supabase: SupabaseClient;
  locale: string;
}

interface TotpFactor {
  id: string;
  friendly_name?: string | null;
  status: string;
}

export default function TwoFactorCard({ supabase, locale }: TwoFactorCardProps) {
  const isPt = locale === "pt";
  const [loading, setLoading] = useState(true);
  const [verifiedFactor, setVerifiedFactor] = useState<TotpFactor | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [pendingFactorId, setPendingFactorId] = useState<string | null>(null);
  const [qrCodeSvg, setQrCodeSvg] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [disabling, setDisabling] = useState(false);

  const loadFactors = useCallback(async () => {
    if (!supabase?.auth?.mfa?.listFactors) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) {
        console.warn("Failed to load MFA factors:", error.message);
        return;
      }
      const verified = data?.totp?.find((f) => f.status === "verified") ?? null;
      setVerifiedFactor(verified);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadFactors();
  }, [loadFactors]);

  const handleStartEnroll = async () => {
    setEnrolling(true);
    try {
      // Clean up any stale unverified TOTP factors before enrolling a new one
      const { data: existing } = await supabase.auth.mfa.listFactors();
      const unverified = existing?.totp?.filter((f) => f.status !== "verified") ?? [];
      for (const f of unverified) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "ScoreBoard Authenticator",
      });

      if (error || !data) {
        toast.error(error?.message || (isPt ? "Não foi possível iniciar 2FA." : "Could not start 2FA setup."));
        return;
      }

      setPendingFactorId(data.id);
      setQrCodeSvg(data.totp.qr_code);
      setTotpSecret(data.totp.secret);
      setVerifyCode("");
    } finally {
      setEnrolling(false);
    }
  };

  const handleCancelEnroll = async () => {
    const idToRemove = pendingFactorId;
    setPendingFactorId(null);
    setQrCodeSvg(null);
    setTotpSecret(null);
    setVerifyCode("");
    if (idToRemove) {
      await supabase.auth.mfa.unenroll({ factorId: idToRemove });
    }
  };

  const handleVerifyEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFactorId || verifyCode.trim().length < 6) return;

    setVerifying(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: pendingFactorId,
        code: verifyCode.trim(),
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success(isPt ? "Autenticação de dois fatores ativada." : "Two-factor authentication enabled.");
      setPendingFactorId(null);
      setQrCodeSvg(null);
      setTotpSecret(null);
      setVerifyCode("");
      await loadFactors();
    } finally {
      setVerifying(false);
    }
  };

  const handleDisable = async () => {
    if (!verifiedFactor) return;
    setDisabling(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: verifiedFactor.id });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(isPt ? "Autenticação de dois fatores desativada." : "Two-factor authentication disabled.");
      setVerifiedFactor(null);
    } finally {
      setDisabling(false);
    }
  };

  return (
    <div className="bg-surface-container rounded-2xl p-6 sm:p-8 border border-outline-variant">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg font-semibold text-text-primary">
            {isPt ? "Autenticação de Dois Fatores (2FA)" : "Two-Factor Authentication (2FA)"}
          </h2>
          {!loading && verifiedFactor && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {isPt ? "Ativa" : "Enabled"}
            </span>
          )}
        </div>
      </div>

      <p className="text-xs text-text-muted mb-5 leading-relaxed max-w-2xl">
        {isPt
          ? "Protege a tua conta com um código de 6 dígitos de uma aplicação autenticadora (Google Authenticator, 1Password, Authy)."
          : "Protect your account with a 6-digit code from an authenticator app (Google Authenticator, 1Password, Authy)."}
      </p>

      {loading ? (
        <div className="h-9 w-36 rounded-lg bg-surface-container-high animate-pulse" />
      ) : verifiedFactor ? (
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-surface-container-high border border-outline-variant max-w-xl">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-[20px] text-emerald-400">verified_user</span>
            <div>
              <p className="text-xs font-medium text-text-primary">
                {verifiedFactor.friendly_name || "Authenticator App (TOTP)"}
              </p>
              <p className="text-[11px] text-text-muted">
                {isPt ? "Verificação por código TOTP ativa" : "TOTP verification active"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDisable}
            disabled={disabling}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-error/10 text-error border border-error/30 hover:bg-error/20 transition-colors cursor-pointer disabled:opacity-40"
          >
            {disabling
              ? isPt ? "A desativar..." : "Disabling..."
              : isPt ? "Desativar 2FA" : "Disable 2FA"}
          </button>
        </div>
      ) : pendingFactorId && qrCodeSvg ? (
        <form onSubmit={handleVerifyEnroll} className="space-y-4 max-w-md">
          <div className="p-4 rounded-xl bg-white inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrCodeSvg}
              alt="2FA QR Code"
              className="w-40 h-40"
            />
          </div>

          {totpSecret && (
            <div>
              <p className="text-[11px] text-text-muted mb-1">
                {isPt ? "Ou introduz esta chave manualmente:" : "Or enter this setup key manually:"}
              </p>
              <code className="block px-3 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-xs font-mono text-text-primary select-all break-all">
                {totpSecret}
              </code>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              {isPt ? "Código de verificação (6 dígitos)" : "Verification code (6 digits)"}
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="w-full px-3.5 py-2.5 bg-surface-container-high rounded-lg border border-outline-variant text-text-primary font-mono text-sm tracking-widest outline-none focus:border-outline transition-colors"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={verifying || verifyCode.length < 6}
              className="bg-text-primary hover:bg-white text-surface-container-lowest px-5 py-2.5 rounded-lg font-medium text-xs transition-colors disabled:opacity-40 cursor-pointer"
            >
              {verifying
                ? isPt ? "A verificar..." : "Verifying..."
                : isPt ? "Verificar e Ativar" : "Verify & Enable"}
            </button>
            <button
              type="button"
              onClick={handleCancelEnroll}
              className="px-4 py-2.5 rounded-lg text-xs font-medium text-text-muted hover:text-text-primary border border-outline-variant transition-colors cursor-pointer"
            >
              {isPt ? "Cancelar" : "Cancel"}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={handleStartEnroll}
          disabled={enrolling}
          className="bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-text-primary px-4 py-2.5 rounded-lg font-medium text-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-[16px]">shield</span>
          {enrolling
            ? isPt ? "A preparar..." : "Setting up..."
            : isPt ? "Ativar 2FA" : "Enable 2FA"}
        </button>
      )}
    </div>
  );
}
