"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { type EmailOtpType } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n";

function ConfirmContent() {
  const searchParams = useSearchParams();
  const { locale, t } = useLanguage();
  const langParam = searchParams.get("lang");
  const effectiveLocale =
    langParam === "pt" || langParam === "es" || langParam === "en"
      ? langParam
      : locale;

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [verifiedType, setVerifiedType] = useState<EmailOtpType | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const token_hash = searchParams.get("token_hash");
    const type = searchParams.get("type") as EmailOtpType | null;

    if (!token_hash || !type) {
      setStatus("error");
      setErrorMessage(t("authConfirm.missingParams"));
      return;
    }

    const verify = async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { error } = await supabase.auth.verifyOtp({
          type,
          token_hash,
        });

        if (error) {
          setStatus("error");
          setErrorMessage(error.message);
        } else {
          setVerifiedType(type);
          setStatus("success");

          if (type === "recovery") {
            setTimeout(() => {
              window.location.href = `/auth/reset-password?lang=${effectiveLocale}`;
            }, 800);
            return;
          }

          const isMobile =
            /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
            (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

          if (isMobile) {
            setTimeout(() => {
              window.location.href = "scoreboard://auth/callback";
            }, 600);
          }
        }
      } catch (err: any) {
        setStatus("error");
        setErrorMessage(
          err?.message || t("authConfirm.unexpectedError")
        );
      }
    };

    verify();
  }, [searchParams, effectiveLocale, t]);

  if (status === "loading") {
    return (
      <div className="w-full max-w-md bg-surface-container-low border border-outline-variant/10 rounded-[2.5rem] p-8 text-center shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="w-16 h-16 mx-auto mb-6 border-4 border-text-muted/30 border-t-text-primary rounded-full animate-spin" />
        <h2 className="font-headline text-2xl font-black uppercase tracking-tight text-on-surface mb-2">
          {t("authConfirm.verifyingTitle")}
        </h2>
        <p className="font-label text-xs uppercase tracking-widest text-on-surface-variant/70">
          {t("authConfirm.pleaseWait")}
        </p>
      </div>
    );
  }

  if (status === "success") {
    const isRecovery = verifiedType === "recovery";
    return (
      <div className="w-full max-w-md bg-surface-container-low border border-outline-variant/10 rounded-[2.5rem] p-8 text-center shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
          <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <h1 className="font-headline text-3xl font-black uppercase tracking-tight text-on-surface mb-2">
          {isRecovery
            ? t("authConfirm.recoveryCompleteTitle")
            : t("authConfirm.accountVerifiedTitle")}
        </h1>
        <p className="font-label text-xs uppercase tracking-widest text-emerald-400 font-bold mb-4">
          {isRecovery
            ? t("authConfirm.redirectingReset")
            : t("authConfirm.emailVerifiedBadge")}
        </p>

        <p className="text-sm text-on-surface-variant/80 mb-8 leading-relaxed">
          {isRecovery
            ? t("authConfirm.recoveryDesc")
            : t("authConfirm.verifiedDesc")}
        </p>

        <div className="space-y-3">
          {isRecovery ? (
            <Link
              href={`/auth/reset-password?lang=${effectiveLocale}`}
              className="block w-full bg-text-primary text-surface-container-lowest hover:bg-white py-3 rounded-xl font-label text-xs font-bold uppercase tracking-wider transition-colors"
            >
              {t("authConfirm.setNewPassword")}
            </Link>
          ) : (
            <>
              <a
                href="scoreboard://auth/callback"
                className="block w-full bg-text-primary text-surface-container-lowest hover:bg-white py-3 rounded-xl font-label text-xs font-bold uppercase tracking-wider transition-colors"
              >
                {t("authConfirm.openApp")}
              </a>

              <Link
                href="/"
                className="block w-full bg-surface-container hover:bg-surface-container-high text-text-primary py-3 rounded-xl font-label text-xs font-bold uppercase tracking-wider border border-outline-variant transition-colors"
              >
                {t("authConfirm.continueWeb")}
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md bg-surface-container-low border border-outline-variant/10 rounded-[2.5rem] p-8 text-center shadow-2xl animate-in zoom-in-95 duration-200">
      <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
        <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.5"
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
      </div>

      <h1 className="font-headline text-2xl font-black uppercase tracking-tight text-on-surface mb-2">
        {t("authConfirm.invalidLinkTitle")}
      </h1>
      <p className="font-label text-xs uppercase tracking-widest text-amber-400 font-bold mb-4">
        {t("authConfirm.linkExpiredBadge")}
      </p>

      <p className="text-sm text-on-surface-variant/80 mb-8 leading-relaxed">
        {errorMessage || t("authConfirm.invalidLinkFallback")}
      </p>

      <Link
        href="/"
        className="block w-full bg-text-primary text-surface-container-lowest hover:bg-white py-3 rounded-xl font-label text-xs font-bold uppercase tracking-wider transition-colors"
      >
        {t("authConfirm.goToScoreboard")}
      </Link>
    </div>
  );
}

export default function AuthConfirmPage() {
  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <Suspense
        fallback={
          <div className="w-full max-w-md bg-surface-container-low border border-outline-variant/10 rounded-[2.5rem] p-8 text-center shadow-2xl">
            <div className="w-16 h-16 mx-auto mb-6 border-4 border-text-muted/30 border-t-text-primary rounded-full animate-spin" />
            <h2 className="font-headline text-2xl font-black uppercase tracking-tight text-on-surface mb-2">
              Loading...
            </h2>
          </div>
        }
      >
        <ConfirmContent />
      </Suspense>
    </div>
  );
}
