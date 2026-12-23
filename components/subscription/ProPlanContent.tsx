"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { toast } from "sonner";
import { useTranslation } from "@/lib/i18n/LanguageContext";
import {
  DEFAULT_STRIPE_PRICES,
  fetchStripePrices,
  formatStripeAmount,
  openStripeBillingPortal,
  startStripeCheckout,
  type StripePricesMap,
} from "@/lib/stripe/billing";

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
  const [currency, setCurrency] = useState<"eur" | "usd">("eur");
  const [prices, setPrices] = useState<StripePricesMap>(DEFAULT_STRIPE_PRICES);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      const lang = typeof navigator !== "undefined" ? navigator.language : "";
      const isAmericas =
        tz.startsWith("America/") ||
        tz.startsWith("US/") ||
        tz === "Pacific/Honolulu" ||
        (!tz && lang === "en-US");
      if (isAmericas) {
        setCurrency("usd");
      }
    } catch {
      // Keep default EUR
    }

    let active = true;
    fetchStripePrices().then((data) => {
      if (active) setPrices(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const currencyPrices = prices[currency];
  const monthlyAmount = currencyPrices.monthly?.unitAmount ?? 399;
  const annualAmount = currencyPrices.annual?.unitAmount ?? 3499;
  const savingsPct = currencyPrices.savingsPercent ?? 27;
  const annualMonthlyEquiv = formatStripeAmount(Math.floor(annualAmount / 12), currency);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [loadingCycle, setLoadingCycle] = useState<"monthly" | "annual" | null>(null);
  const [voucherCode, setVoucherCode] = useState("");
  const [redeemingVoucher, setRedeemingVoucher] = useState(false);
  const [showVoucherInput, setShowVoucherInput] = useState(isAlreadyPro);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const handleStripeCheckout = async (cycle: "monthly" | "annual") => {
    try {
      setLoadingCycle(cycle);
      const url = await startStripeCheckout(supabase, cycle, currency);
      window.location.href = url;
    } catch (err: any) {
      if (err?.message === "AUTH_REQUIRED") {
        toast.error(isPt ? "Inicie sessão primeiro" : "Please log in first");
        return;
      }
      console.error("Stripe Checkout Error:", err);
      toast.error(err?.message || (isPt ? "Erro ao iniciar pagamento" : "Failed to initiate checkout"));
    } finally {
      setLoadingCycle(null);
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

  const comparisonRows: Array<{ label: string; description?: string; free: boolean; pro: boolean }> = [
    {
      label: isPt ? "Jogos & marcadores ao vivo" : "Live matches & scoreboards",
      free: true,
      pro: true,
    },
    {
      label: isPt ? "Seguir equipas & notificações" : "Follow teams & notifications",
      free: true,
      pro: true,
    },
    {
      label: isPt ? "Criação ilimitada de torneios e ligas" : "Unlimited tournament creation & brackets",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Fases de grupos + eliminação direta" : "Group stages + knockout brackets",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Atribuição e nomeação de árbitros" : "Official referee & umpire assignments",
      description: isPt
        ? "Convide e delegue o marcador a árbitros oficiais"
        : "Invite and delegate live scoring to officials",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Overlay OBS/vMix & exportação PDF/CSV" : "Broadcast overlays & exports",
      description: isPt
        ? "Marcador limpo para streaming + exportação de classificações"
        : "Clean OBS/vMix overlay + PDF/CSV standings",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Plantéis & equipas guardadas" : "Team lineups & saved rosters",
      description: isPt
        ? "Crie plantéis, dorsais e equipas reutilizáveis para os seus jogos"
        : "Create match lineups, squad numbers & reusable club rosters",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Estatísticas detalhadas de jogo" : "Detailed match stats",
      description: isPt
        ? "Ataques, blocos, ases, winners, duplas faltas, erros, marcadores e assistências"
        : "Tag spikes, blocks, aces, winners, double faults, errors, scorers & assists",
      free: false,
      pro: true,
    },
  ];

  return (
    <>
      {isAlreadyPro && (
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

      {/* Free vs PRO Comparison Table */}
      <div className="mb-5 bg-surface-container-low rounded-xl border border-outline-variant overflow-hidden">
        <div className="grid grid-cols-[1fr_52px_52px] items-center px-4 py-2.5 border-b border-outline-variant text-[10px] font-mono uppercase tracking-wider text-text-muted">
          <span>{isPt ? "Funcionalidade" : "Feature"}</span>
          <span className="text-center">Free</span>
          <span className="text-center text-text-primary font-semibold">Pro</span>
        </div>
        <div className="divide-y divide-outline-variant/40">
          {comparisonRows.map((row) => (
            <div key={row.label} className="grid grid-cols-[1fr_52px_52px] items-center px-4 py-2 text-xs">
              <div className="pr-2 min-w-0">
                <span className="text-text-secondary block">{row.label}</span>
                {row.description && (
                  <span className="text-[11px] text-text-muted leading-snug block mt-0.5">
                    {row.description}
                  </span>
                )}
              </div>
              <span className="flex justify-center">
                <span className="material-symbols-outlined text-[15px] text-text-muted">
                  {row.free ? "check" : "remove"}
                </span>
              </span>
              <span className="flex justify-center">
                <span className="material-symbols-outlined text-[15px] text-text-primary">
                  check
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {!isAlreadyPro ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
          {/* Annual Plan Card */}
          <div className="flex flex-col justify-between p-4 rounded-xl bg-surface-container-high border border-text-muted/40">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-text-primary">
                  {isPt ? "PRO Anual" : "PRO Annual"}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 leading-none rounded bg-surface-container text-text-secondary border border-outline-variant">
                  -{savingsPct}%
                </span>
              </div>
              <div className="flex items-baseline gap-1 mb-1">
                <span className="font-mono text-2xl font-bold text-text-primary tabular-nums">
                  {formatStripeAmount(annualAmount, currency)}
                </span>
                <span className="font-mono text-[11px] text-text-muted">
                  {isPt ? "/ ano" : "/ year"}
                </span>
              </div>
              <p className="text-[11px] text-text-muted mb-4">
                {isPt ? `~${annualMonthlyEquiv}/mês` : `~${annualMonthlyEquiv}/mo`}
              </p>
            </div>
            {isGuest ? (
              <Link
                href="/?auth=signup&next=/pricing"
                className="w-full h-10 px-3 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-[11px] tracking-wider uppercase whitespace-nowrap transition-colors flex items-center justify-center shadow-sm"
              >
                {isPt ? "Começar" : "Get Started"}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => handleStripeCheckout("annual")}
                disabled={loadingCycle !== null}
                className="w-full h-10 px-3 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-[11px] tracking-wider uppercase whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center shadow-sm"
              >
                {loadingCycle === "annual" ? (
                  <div className="w-4 h-4 border-2 border-surface-container-lowest/30 border-t-surface-container-lowest rounded-full animate-spin" />
                ) : (
                  <span>{isPt ? "Subscrever Anual" : "Subscribe Annual"}</span>
                )}
              </button>
            )}
          </div>

          {/* Monthly Plan Card */}
          <div className="flex flex-col justify-between p-4 rounded-xl bg-surface-container-low border border-outline-variant">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-text-primary">
                  {isPt ? "PRO Mensal" : "PRO Monthly"}
                </span>
              </div>
              <div className="flex items-baseline gap-1 mb-1">
                <span className="font-mono text-2xl font-bold text-text-primary tabular-nums">
                  {formatStripeAmount(monthlyAmount, currency)}
                </span>
                <span className="font-mono text-[11px] text-text-muted">
                  {isPt ? "/ mês" : "/ month"}
                </span>
              </div>
              <p className="text-[11px] text-text-muted mb-4">
                {isPt ? "Cancele a qualquer momento" : "Cancel anytime"}
              </p>
            </div>
            {isGuest ? (
              <Link
                href="/?auth=signup&next=/pricing"
                className="w-full h-10 px-3 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-text-primary font-medium text-[11px] tracking-wider uppercase whitespace-nowrap border border-outline-variant transition-colors flex items-center justify-center"
              >
                {isPt ? "Começar" : "Get Started"}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => handleStripeCheckout("monthly")}
                disabled={loadingCycle !== null}
                className="w-full h-10 px-3 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-text-primary font-medium text-[11px] tracking-wider uppercase whitespace-nowrap border border-outline-variant transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center"
              >
                {loadingCycle === "monthly" ? (
                  <div className="w-4 h-4 border-2 border-text-primary/30 border-t-text-primary rounded-full animate-spin" />
                ) : (
                  <span>{isPt ? "Subscrever Mensal" : "Subscribe Monthly"}</span>
                )}
              </button>
            )}
          </div>
        </div>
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
