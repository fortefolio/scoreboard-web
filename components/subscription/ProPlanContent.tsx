"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { toast } from "sonner";
import { useTranslation } from "@/lib/i18n/LanguageContext";
import { startStripeCheckout, openStripeBillingPortal } from "@/lib/stripe/billing";

interface ProPlanContentProps {
  isAlreadyPro?: boolean;
  isGuest?: boolean;
  onSuccess?: () => void;
  onDone?: () => void;
  showManageBilling?: boolean;
}

export function ProPlanContent({
  isAlreadyPro = false,
  isGuest = false,
  onSuccess,
  onDone,
  showManageBilling = false,
}: ProPlanContentProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("annual");
  const [currency, setCurrency] = useState<"eur" | "usd">("eur");
  const [loadingCheckout, setLoadingCheckout] = useState(false);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      const lang = typeof navigator !== "undefined" ? navigator.language : "";
      const isAmericas =
        tz.startsWith("America/") ||
        tz.startsWith("US/") ||
        tz === "Pacific/Honolulu" ||
        (!tz.startsWith("Europe/") && lang === "en-US");
      if (isAmericas) {
        setCurrency("usd");
      }
    } catch {
      // Keep default EUR
    }
  }, []);

  const currencySymbol = currency === "usd" ? "$" : "€";
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [voucherCode, setVoucherCode] = useState("");
  const [redeemingVoucher, setRedeemingVoucher] = useState(false);
  const [showVoucherInput, setShowVoucherInput] = useState(isAlreadyPro);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const handleStripeCheckout = async () => {
    try {
      setLoadingCheckout(true);
      const url = await startStripeCheckout(supabase, billingCycle, currency);
      window.location.href = url;
    } catch (err: any) {
      if (err?.message === "AUTH_REQUIRED") {
        toast.error(isPt ? "Inicie sessão primeiro" : "Please log in first");
        return;
      }
      console.error("Stripe Checkout Error:", err);
      toast.error(err?.message || (isPt ? "Erro ao iniciar pagamento" : "Failed to initiate checkout"));
    } finally {
      setLoadingCheckout(false);
    }
  };

  const handleManageBilling = async () => {
    try {
      setLoadingPortal(true);
      const url = await openStripeBillingPortal(supabase);
      window.location.href = url;
    } catch (err: any) {
      toast.error(err?.message || (isPt ? "Erro ao abrir portal de faturação" : "Failed to open billing portal"));
    } finally {
      setLoadingPortal(false);
    }
  };

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = voucherCode.trim().toUpperCase();

    if (!cleanCode) {
      toast.error(isPt ? "Introduza um código válido" : "Please enter a valid voucher code");
      return;
    }

    try {
      setRedeemingVoucher(true);
      const { data, error } = await supabase.rpc("redeem_voucher", {
        code_input: cleanCode,
      });

      if (error) throw error;

      if (data?.success) {
        toast.success(
          data.message || (isPt ? "Voucher ativado com sucesso!" : "Voucher redeemed successfully!")
        );
        setVoucherCode("");
        if (onSuccess) onSuccess();
        if (onDone) onDone();
        window.location.reload();
      } else {
        toast.error(data?.message || (isPt ? "Código inválido ou expirado" : "Invalid or expired voucher code"));
      }
    } catch (err: any) {
      console.error("Voucher error:", err);
      toast.error(err?.message || (isPt ? "Erro ao validar voucher" : "Error redeeming voucher"));
    } finally {
      setRedeemingVoucher(false);
    }
  };

  const features = [
    isPt ? "Criação ilimitada de torneios e ligas" : "Unlimited tournament creation & brackets",
    isPt ? "Fases de grupos + fases a eliminar automatizadas" : "Group stages + knockout brackets support",
    isPt ? "Atribuição e nomeação de árbitros oficiais" : "Official referee & umpire assignments",
    isPt ? "Exportação de resultados e classificações (PDF / CSV)" : "Export fixtures & standings (PDF / CSV)",
    isPt ? "Marcador limpo para transmissões em direto (OBS / vMix)" : "Clean broadcast scoreboard overlay for live streams (OBS / vMix)",
  ];

  return (
    <>
      {!isAlreadyPro ? (
        <>
          <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant max-w-xs mx-auto mb-6">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`flex-1 h-8 text-xs font-medium rounded-lg border transition-colors cursor-pointer flex items-center justify-center ${
                billingCycle === "monthly"
                  ? "bg-surface-container text-text-primary border-outline-variant shadow-sm"
                  : "border-transparent text-text-muted hover:text-text-primary"
              }`}
            >
              {isPt ? "Mensal" : "Monthly"}
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("annual")}
              className={`flex-1 h-8 text-xs font-medium rounded-lg border transition-colors relative flex items-center justify-center gap-1.5 cursor-pointer ${
                billingCycle === "annual"
                  ? "bg-surface-container text-text-primary border-outline-variant shadow-sm"
                  : "border-transparent text-text-muted hover:text-text-primary"
              }`}
            >
              <span>{isPt ? "Anual" : "Annual"}</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 leading-none rounded bg-surface-container-high text-text-secondary border border-outline-variant">
                -27%
              </span>
            </button>
          </div>

          <div className="text-center mb-6">
            <div className="flex items-baseline justify-center gap-1.5 min-h-[48px]">
              <span className="font-mono text-4xl sm:text-5xl font-bold text-text-primary tracking-tight tabular-nums">
                {billingCycle === "annual" ? `${currencySymbol}34.99` : `${currencySymbol}3.99`}
              </span>
              <span className="font-mono text-xs text-text-muted whitespace-nowrap">
                {billingCycle === "annual"
                  ? isPt ? `/ ano (~${currencySymbol}2.91/mês)` : `/ year (~${currencySymbol}2.91/mo)`
                  : isPt ? "/ mês" : "/ month"}
              </span>
            </div>
            <p className="text-[11px] font-mono text-text-muted mt-1">
              {isPt ? "Cancele a qualquer momento. Sem compromissos." : "Cancel anytime. No lock-in."}
            </p>
          </div>
        </>
      ) : (
        <div className="mb-6 bg-surface-container-high border border-outline-variant rounded-xl p-4 text-center">
          <span className="text-text-primary font-medium text-xs block mb-1">
            ✓ {isPt ? "Subscrição Pro Ativa" : "Active Pro Subscription"}
          </span>
          <span className="text-text-muted text-[11px]">
            {isPt
              ? "Pode criar torneios ilimitados e nomear árbitros livremente."
              : "You can create unlimited competitions and assign match officials."}
          </span>
        </div>
      )}

      <div className="space-y-2.5 mb-6 bg-surface-container-low p-4 rounded-xl border border-outline-variant">
        {features.map((feature, i) => (
          <div key={i} className="flex items-center gap-2.5 text-xs text-text-secondary">
            <span className="material-symbols-outlined text-[15px] text-text-muted shrink-0">check</span>
            <span>{feature}</span>
          </div>
        ))}
      </div>

      {!isAlreadyPro ? (
        isGuest ? (
          <Link
            href="/?auth=signup&next=/pricing"
            className="w-full py-3 px-6 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-xs tracking-wider uppercase transition-colors flex items-center justify-center gap-2 shadow-sm"
          >
            <span>{isPt ? "Começar com Pro" : "Get Started with Pro"}</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={handleStripeCheckout}
            disabled={loadingCheckout}
            className="w-full py-3 px-6 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-xs tracking-wider uppercase transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 shadow-sm"
          >
            {loadingCheckout ? (
              <div className="w-4 h-4 border-2 border-surface-container-lowest/30 border-t-surface-container-lowest rounded-full animate-spin" />
            ) : (
              <span>{isPt ? "Subscrever Pro" : "Subscribe to Pro"}</span>
            )}
          </button>
        )
      ) : showManageBilling ? (
        <button
          type="button"
          onClick={handleManageBilling}
          disabled={loadingPortal}
          className="w-full py-3 px-6 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-text-primary font-medium text-xs tracking-wider uppercase border border-outline-variant transition-colors cursor-pointer disabled:opacity-50"
        >
          {loadingPortal ? "..." : isPt ? "Gerir Subscrição" : "Manage Billing"}
        </button>
      ) : onDone ? (
        <button
          type="button"
          onClick={onDone}
          className="w-full py-3 px-6 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-text-primary font-medium text-xs tracking-wider uppercase border border-outline-variant transition-colors cursor-pointer"
        >
          {isPt ? "Fechar" : "Done"}
        </button>
      ) : null}

      <div className="mt-5 pt-4 border-t border-outline-variant text-center">
        {isGuest ? (
          <Link
            href="/?auth=login&next=/pricing"
            className="text-xs text-text-muted hover:text-text-primary transition-colors underline underline-offset-4"
          >
            {isPt ? "Tem um voucher de clube? Inicie sessão para resgatar" : "Have a club voucher? Sign in to redeem"}
          </Link>
        ) : !showVoucherInput && !isAlreadyPro ? (
          <button
            type="button"
            onClick={() => setShowVoucherInput(true)}
            className="text-xs text-text-muted hover:text-text-primary transition-colors underline underline-offset-4 cursor-pointer"
          >
            {isPt ? "Tem um voucher de clube ou código beta? Clique aqui" : "Have a club voucher or beta code? Redeem here"}
          </button>
        ) : (
          <form onSubmit={handleRedeemVoucher} className="space-y-2 mt-2">
            <p className="text-[11px] font-mono text-text-muted mb-1 font-medium">
              {isPt ? "Resgatar Voucher de Clube / Código Beta:" : "Redeem Club Voucher or Beta Code:"}
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder={isPt ? "Ex: BETA-CLUB-60D" : "e.g. BETA-CLUB-60D"}
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value)}
                className="flex-1 bg-surface-container-high border border-outline-variant rounded-lg px-3 py-2 text-xs text-text-primary placeholder:text-text-muted/60 focus:outline-none focus:border-outline font-mono uppercase tracking-wider"
                disabled={redeemingVoucher}
                autoFocus={showVoucherInput && !isAlreadyPro}
              />
              <button
                type="submit"
                disabled={redeemingVoucher || !voucherCode.trim()}
                className="bg-text-primary hover:bg-white text-surface-container-lowest disabled:opacity-50 px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-sm"
              >
                {redeemingVoucher ? (
                  <div className="w-3.5 h-3.5 border-2 border-surface-container-lowest/30 border-t-surface-container-lowest rounded-full animate-spin" />
                ) : (
                  <span>{isPt ? "Ativar" : "Redeem"}</span>
                )}
              </button>
            </div>
            {!isAlreadyPro && (
              <button
                type="button"
                onClick={() => setShowVoucherInput(false)}
                className="text-[11px] font-mono text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              >
                {isPt ? "Cancelar" : "Cancel"}
              </button>
            )}
          </form>
        )}
      </div>
    </>
  );
}
