"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation } from "@/lib/i18n/LanguageContext";
import {
  DEFAULT_STRIPE_PRICES,
  fetchStripePrices,
  formatStripeAmount,
  openStripeBillingPortal,
  startStripeCheckout,
  type StripePricesMap,
} from "@/lib/stripe/billing";

export default function PricingPage() {
  const { user, supabase } = useAuth();
  const { locale } = useTranslation();
  const isPt = locale === "pt";

  const [subscriptionTier, setSubscriptionTier] = useState<string>("free");
  const [billingCycle, setBillingCycle] = useState<"annual" | "monthly">("annual");
  const [currency, setCurrency] = useState<"eur" | "usd">("eur");
  const [prices, setPrices] = useState<StripePricesMap>(DEFAULT_STRIPE_PRICES);
  const [loadingCheckout, setLoadingCheckout] = useState(false);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [showVoucher, setShowVoucher] = useState(false);
  const [voucherCode, setVoucherCode] = useState("");
  const [redeemingVoucher, setRedeemingVoucher] = useState(false);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      const lang = typeof navigator !== "undefined" ? navigator.language : "";
      const isAmericas =
        tz.startsWith("America/") ||
        tz.startsWith("US/") ||
        tz === "Pacific/Honolulu" ||
        (!tz && lang === "en-US");
      if (isAmericas) setCurrency("usd");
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

  useEffect(() => {
    let active = true;
    if (!user) {
      setSubscriptionTier("free");
      return;
    }
    supabase
      .from("users")
      .select("subscription_tier")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (active && data?.subscription_tier) {
          setSubscriptionTier(data.subscription_tier);
        }
      });
    return () => {
      active = false;
    };
  }, [user, supabase]);

  const isAlreadyPro = subscriptionTier === "pro";
  const currencyPrices = prices[currency];
  const monthlyAmount = currencyPrices.monthly?.unitAmount ?? 399;
  const annualAmount = currencyPrices.annual?.unitAmount ?? 3499;
  const savingsPct = currencyPrices.savingsPercent ?? 27;
  const annualMonthlyEquiv = formatStripeAmount(Math.floor(annualAmount / 12), currency);
  const proPrice =
    billingCycle === "annual"
      ? formatStripeAmount(annualAmount, currency)
      : formatStripeAmount(monthlyAmount, currency);
  const proPeriod =
    billingCycle === "annual"
      ? isPt
        ? "/ ano"
        : "/ year"
      : isPt
      ? "/ mês"
      : "/ month";
  const proSubtext =
    billingCycle === "annual"
      ? isPt
        ? `~${annualMonthlyEquiv}/mês · Poupe ${savingsPct}%`
        : `~${annualMonthlyEquiv}/mo · Save ${savingsPct}%`
      : isPt
      ? "Cancele a qualquer momento"
      : "Cancel anytime";
  const proCtaLabel =
    billingCycle === "annual"
      ? isPt
        ? "Subscrever Anual"
        : "Subscribe Annual"
      : isPt
      ? "Subscrever Mensal"
      : "Subscribe Monthly";

  const rows: Array<{ label: string; description?: string; free: boolean; pro: boolean }> = [
    { label: isPt ? "Marcadores em direto (todos os desportos)" : "Live scoreboards (all sports)", free: true, pro: true },
    { label: isPt ? "Modo árbitro com fila offline" : "Referee mode with offline sync", free: true, pro: true },
    { label: isPt ? "Partilha pública & jogos ilimitados" : "Public sharing & unlimited matches", free: true, pro: true },
    { label: isPt ? "Seguir equipas & notificações" : "Follow teams & notifications", free: true, pro: true },
    { label: isPt ? "Criação ilimitada de torneios e ligas" : "Unlimited tournament creation & brackets", free: false, pro: true },
    { label: isPt ? "Fases de grupos + eliminação direta" : "Group stages + knockout brackets", free: false, pro: true },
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

  const handleCheckout = async () => {
    const client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    try {
      setLoadingCheckout(true);
      const url = await startStripeCheckout(client, billingCycle, currency);
      window.location.href = url;
    } catch (err: any) {
      if (err?.message === "AUTH_REQUIRED") {
        toast.error(isPt ? "Inicie sessão primeiro" : "Please log in first");
        return;
      }
      toast.error(err?.message || (isPt ? "Erro ao iniciar pagamento" : "Failed to initiate checkout"));
    } finally {
      setLoadingCheckout(false);
    }
  };

  const handleManageBilling = async () => {
    const client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    try {
      setLoadingPortal(true);
      const url = await openStripeBillingPortal(client);
      window.location.href = url;
    } catch (err: any) {
      toast.error(err?.message || (isPt ? "Erro ao abrir portal" : "Failed to open billing portal"));
    } finally {
      setLoadingPortal(false);
    }
  };

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = voucherCode.trim().toUpperCase();
    if (!cleanCode) return;

    const client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    try {
      setRedeemingVoucher(true);
      const { data, error } = await client.rpc("redeem_voucher", { code_input: cleanCode });
      if (error) throw error;
      if (data?.success) {
        toast.success(data.message || (isPt ? "Voucher ativado!" : "Voucher redeemed!"));
        setVoucherCode("");
        window.location.reload();
      } else {
        toast.error(data?.message || (isPt ? "Código inválido ou expirado" : "Invalid or expired voucher code"));
      }
    } catch (err: any) {
      toast.error(err?.message || (isPt ? "Erro ao validar voucher" : "Error redeeming voucher"));
    } finally {
      setRedeemingVoucher(false);
    }
  };

  const renderProCta = () => {
    if (isAlreadyPro) {
      return (
        <button
          type="button"
          onClick={handleManageBilling}
          disabled={loadingPortal}
          className="w-full h-10 px-4 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-text-primary font-medium text-xs tracking-wide whitespace-nowrap border border-outline-variant transition-colors cursor-pointer disabled:opacity-50"
        >
          {loadingPortal ? "..." : isPt ? "Gerir subscrição" : "Manage billing"}
        </button>
      );
    }
    if (!user) {
      return (
        <Link
          href="/?auth=signup&next=/pricing"
          className="w-full h-10 px-4 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-xs tracking-wide whitespace-nowrap transition-colors flex items-center justify-center"
        >
          {proCtaLabel}
        </Link>
      );
    }
    return (
      <button
        type="button"
        onClick={handleCheckout}
        disabled={loadingCheckout}
        className="w-full h-10 px-4 rounded-xl bg-text-primary hover:bg-white text-surface-container-lowest font-medium text-xs tracking-wide whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center"
      >
        {loadingCheckout ? (
          <div className="w-4 h-4 border-2 border-surface-container-lowest/30 border-t-surface-container-lowest rounded-full animate-spin" />
        ) : (
          proCtaLabel
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen py-12 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="text-center mb-10">
        <h1 className="text-3xl sm:text-4xl font-semibold text-text-primary tracking-tight">
          {isPt ? "Simples para jogar. Poderoso para organizar." : "Simple to score. Built to host."}
        </h1>
        <p className="text-sm text-text-muted mt-3 max-w-xl mx-auto leading-relaxed">
          {isPt
            ? "Use os marcadores em direto gratuitamente para sempre, ou passe a Pro para organizar torneios, overlays e estatísticas PRO."
            : "Score individual matches for free forever, or upgrade to Pro for tournaments, broadcast overlays, and detailed match stats."}
        </p>
      </div>

      {/* Desktop: Unified 3-Column Comparison Matrix (no outer box soup) */}
      <div className="hidden md:block">
        {/* Header Row */}
        <div className="grid grid-cols-[1fr_220px_240px] items-stretch">
          <div className="flex flex-col justify-end pb-6 pr-6 border-b border-outline-variant/60">
            <span className="text-xs font-medium text-text-muted">
              {isPt ? "Compare os planos" : "Compare plans"}
            </span>
          </div>

          <div className="flex flex-col justify-between p-6 border-b border-outline-variant/60 text-center">
            <div className="flex flex-col items-center">
              <div className="h-7 flex items-center justify-center">
                <span className="text-sm font-medium text-text-primary">
                  {isPt ? "Gratuito" : "Free"}
                </span>
              </div>
              <div className="flex items-baseline justify-center gap-1 mt-3">
                <span className="font-mono text-3xl font-semibold text-text-primary tabular-nums">
                  {formatStripeAmount(0, currency).replace(".00", "")}
                </span>
                <span className="font-mono text-xs text-text-muted">
                  {isPt ? "/ sempre" : "/ forever"}
                </span>
              </div>
              <p className="text-[11px] text-text-muted mt-1.5 mb-5">
                {isPt ? "Sem cartão necessário" : "No credit card required"}
              </p>
            </div>
            <Link
              href={user ? "/my-matches" : "/?auth=signup"}
              className="w-full h-10 px-4 rounded-xl bg-transparent hover:bg-surface-container text-text-secondary hover:text-text-primary font-medium text-xs tracking-wide whitespace-nowrap border border-outline-variant transition-colors flex items-center justify-center"
            >
              {user
                ? isPt ? "Ir para os Meus Jogos" : "Go to My Matches"
                : isPt ? "Começar grátis" : "Start free"}
            </Link>
          </div>

          <div className="flex flex-col justify-between p-6 bg-surface-container border-x border-t border-outline rounded-t-2xl text-center">
            <div className="flex flex-col items-center">
              <div className="h-7 flex items-center justify-center gap-2">
                <span className="text-sm font-medium text-text-primary">Pro</span>
                {isAlreadyPro && (
                  <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-surface-container-high text-text-secondary border border-outline-variant">
                    {isPt ? "Ativo" : "Active"}
                  </span>
                )}
              </div>
              <div className="flex items-baseline justify-center gap-1 mt-3">
                <span className="font-mono text-3xl font-semibold text-text-primary tabular-nums">
                  {proPrice}
                </span>
                <span className="font-mono text-xs text-text-muted">
                  {proPeriod}
                </span>
              </div>
              <p className="text-[11px] text-text-muted mt-1.5 mb-3">{proSubtext}</p>
              {!isAlreadyPro && (
                <div className="inline-flex bg-surface-container-low p-0.5 rounded-lg border border-outline-variant mb-3">
                  <button
                    type="button"
                    onClick={() => setBillingCycle("annual")}
                    className={`h-6 px-2.5 text-[10px] font-medium rounded-md transition-colors cursor-pointer ${
                      billingCycle === "annual"
                        ? "bg-surface-container-highest text-text-primary"
                        : "text-text-muted hover:text-text-primary"
                    }`}
                  >
                    {isPt ? "Anual" : "Annual"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle("monthly")}
                    className={`h-6 px-2.5 text-[10px] font-medium rounded-md transition-colors cursor-pointer ${
                      billingCycle === "monthly"
                        ? "bg-surface-container-highest text-text-primary"
                        : "text-text-muted hover:text-text-primary"
                    }`}
                  >
                    {isPt ? "Mensal" : "Monthly"}
                  </button>
                </div>
              )}
            </div>
            {renderProCta()}
          </div>
        </div>

        {/* Feature Rows */}
        {rows.map((row, idx) => {
          const isLast = idx === rows.length - 1;
          return (
            <div
              key={row.label}
              className="grid grid-cols-[1fr_220px_240px] items-stretch"
            >
              <div className="py-3 pr-6 text-xs text-text-secondary border-b border-outline-variant/40 flex flex-col justify-center">
                <span>{row.label}</span>
                {row.description && (
                  <span className="text-[11px] text-text-muted leading-snug mt-0.5">
                    {row.description}
                  </span>
                )}
              </div>
              <div className="py-3 flex items-center justify-center border-b border-outline-variant/40">
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    row.free ? "text-text-secondary" : "text-text-muted/40"
                  }`}
                >
                  {row.free ? "check" : "remove"}
                </span>
              </div>
              <div
                className={`py-3 flex items-center justify-center bg-surface-container border-x border-outline ${
                  isLast
                    ? "border-b rounded-b-2xl"
                    : "border-b border-b-outline-variant/40"
                }`}
              >
                <span className="material-symbols-outlined text-[16px] text-text-primary">
                  check
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Mobile: Clean 2 Stacked Cards (Pro first) */}
      <div className="md:hidden space-y-4">
        <div className="p-6 rounded-2xl bg-surface-container border border-outline">
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-medium text-text-primary">ScoreBoard Pro</span>
            {isAlreadyPro ? (
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-surface-container-high text-text-secondary border border-outline-variant">
                {isPt ? "Ativo" : "Active"}
              </span>
            ) : (
              <div className="inline-flex bg-surface-container-low p-0.5 rounded-lg border border-outline-variant">
                <button
                  type="button"
                  onClick={() => setBillingCycle("annual")}
                  className={`h-6 px-2 text-[10px] font-medium rounded-md transition-colors cursor-pointer ${
                    billingCycle === "annual"
                      ? "bg-surface-container-highest text-text-primary"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {isPt ? "Anual" : "Annual"}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`h-6 px-2 text-[10px] font-medium rounded-md transition-colors cursor-pointer ${
                    billingCycle === "monthly"
                      ? "bg-surface-container-highest text-text-primary"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {isPt ? "Mensal" : "Monthly"}
                </button>
              </div>
            )}
          </div>
          <div className="flex items-baseline gap-1 mt-3">
            <span className="font-mono text-3xl font-semibold text-text-primary tabular-nums">
              {proPrice}
            </span>
            <span className="font-mono text-xs text-text-muted">{proPeriod}</span>
          </div>
          <p className="text-[11px] text-text-muted mt-1 mb-5">{proSubtext}</p>
          {renderProCta()}
          <div className="mt-5 pt-4 border-t border-outline-variant/60 space-y-2.5">
            <p className="text-[11px] text-text-muted">
              {isPt ? "Tudo no plano gratuito, mais:" : "Everything in Free, plus:"}
            </p>
            {rows
              .filter((r) => !r.free)
              .map((r) => (
                <div key={r.label} className="flex items-center gap-2 text-xs text-text-secondary">
                  <span className="material-symbols-outlined text-[15px] text-text-primary shrink-0">
                    check
                  </span>
                  <span>{r.label}</span>
                </div>
              ))}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-surface-container-low border border-outline-variant">
          <span className="text-base font-medium text-text-primary">
            {isPt ? "Plano Gratuito" : "Free"}
          </span>
          <div className="flex items-baseline gap-1 mt-3">
            <span className="font-mono text-3xl font-semibold text-text-primary tabular-nums">
              {formatStripeAmount(0, currency).replace(".00", "")}
            </span>
            <span className="font-mono text-xs text-text-muted">
              {isPt ? "/ sempre" : "/ forever"}
            </span>
          </div>
          <p className="text-[11px] text-text-muted mt-1 mb-5">
            {isPt ? "Sem cartão necessário" : "No credit card required"}
          </p>
          <Link
            href={user ? "/my-matches" : "/?auth=signup"}
            className="w-full h-10 px-4 rounded-xl bg-transparent hover:bg-surface-container text-text-secondary hover:text-text-primary font-medium text-xs tracking-wide border border-outline-variant transition-colors flex items-center justify-center"
          >
            {user
              ? isPt ? "Ir para os Meus Jogos" : "Go to My Matches"
              : isPt ? "Começar grátis" : "Start free"}
          </Link>
          <div className="mt-5 pt-4 border-t border-outline-variant/60 space-y-2.5">
            {rows
              .filter((r) => r.free)
              .map((r) => (
                <div key={r.label} className="flex items-center gap-2 text-xs text-text-secondary">
                  <span className="material-symbols-outlined text-[15px] text-text-muted shrink-0">
                    check
                  </span>
                  <span>{r.label}</span>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* Voucher Redeem */}
      <div className="mt-8 text-center">
        {!user ? (
          <Link
            href="/?auth=login&next=/pricing"
            className="text-xs text-text-muted hover:text-text-primary transition-colors underline underline-offset-4"
          >
            {isPt
              ? "Tem um voucher de clube? Inicie sessão para resgatar"
              : "Have a club voucher? Sign in to redeem"}
          </Link>
        ) : !showVoucher ? (
          <button
            type="button"
            onClick={() => setShowVoucher(true)}
            className="text-xs text-text-muted hover:text-text-primary transition-colors underline underline-offset-4 cursor-pointer"
          >
            {isPt
              ? "Tem um voucher de clube ou código beta? Clique aqui"
              : "Have a club voucher or beta code? Redeem here"}
          </button>
        ) : (
          <form onSubmit={handleRedeemVoucher} className="max-w-sm mx-auto space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder={isPt ? "Ex: BETA-CLUB-60D" : "e.g. BETA-CLUB-60D"}
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value)}
                className="flex-1 bg-surface-container border border-outline-variant rounded-lg px-3 py-2 text-xs text-text-primary placeholder:text-text-muted/60 focus:outline-none focus:border-outline font-mono uppercase tracking-wider"
                disabled={redeemingVoucher}
                autoFocus
              />
              <button
                type="submit"
                disabled={redeemingVoucher || !voucherCode.trim()}
                className="bg-text-primary hover:bg-white text-surface-container-lowest disabled:opacity-50 px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer"
              >
                {redeemingVoucher ? "..." : isPt ? "Ativar" : "Redeem"}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowVoucher(false)}
              className="text-[11px] font-mono text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            >
              {isPt ? "Cancelar" : "Cancel"}
            </button>
          </form>
        )}
      </div>

      <div className="mt-8 text-center">
        <Link
          href="/"
          className="text-xs text-text-muted hover:text-text-primary transition-colors underline underline-offset-4"
        >
          {isPt ? "← Voltar ao início" : "← Back to Home"}
        </Link>
      </div>
    </div>
  );
}
