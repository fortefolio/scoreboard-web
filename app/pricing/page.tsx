"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation } from "@/lib/i18n/LanguageContext";
import { ProPlanContent } from "@/components/subscription/ProPlanContent";

export default function PricingPage() {
  const { user, supabase } = useAuth();
  const { locale } = useTranslation();
  const isPt = locale === "pt";
  const [subscriptionTier, setSubscriptionTier] = useState<string>("free");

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

  const freeFeatures = [
    isPt ? "Marcadores em direto para os 6 desportos" : "Live scoreboards for all 6 sports",
    isPt ? "Modo árbitro com sincronização offline" : "Referee mode with offline sync queue",
    isPt ? "Partilha pública e atualizações em tempo real" : "Public match sharing & realtime updates",
    isPt ? "Participação em torneios públicos" : "Join & follow public tournaments",
    isPt ? "Gestão de jogos individuais ilimitados" : "Unlimited standalone matches",
  ];

  return (
    <div className="min-h-screen py-12 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
      <div className="text-center mb-10">
        <span className="inline-block text-[11px] font-mono uppercase tracking-widest text-text-muted px-3 py-1 rounded-full bg-surface-container border border-outline-variant mb-4">
          {isPt ? "Planos & Preços" : "Plans & Pricing"}
        </span>
        <h1 className="text-3xl sm:text-4xl font-semibold text-text-primary tracking-tight">
          {isPt ? "Simples para jogar. Poderoso para organizar." : "Simple to score. Built to host."}
        </h1>
        <p className="text-sm text-text-muted mt-3 max-w-xl mx-auto leading-relaxed">
          {isPt
            ? "Use os marcadores em direto gratuitamente para sempre, ou passe a Pro para organizar torneios completos com quadros, árbitros e transmissões."
            : "Score individual matches for free forever, or upgrade to Pro to run full tournaments, assign umpires, and stream overlays."}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Free Tier */}
        <div className="bg-surface-container border border-outline-variant rounded-2xl p-6 sm:p-7 text-text-primary">
          <div className="text-center mb-6">
            <span className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
              {isPt ? "Comunidade" : "Community"}
            </span>
            <h2 className="text-xl sm:text-2xl font-semibold text-text-primary tracking-tight mt-1">
              {isPt ? "Plano Gratuito" : "Free Plan"}
            </h2>
            <p className="text-xs text-text-muted mt-1 leading-relaxed">
              {isPt
                ? "Tudo o que precisa para arbitrar e partilhar jogos individuais."
                : "Everything you need to score and share individual matches."}
            </p>
          </div>

          <div className="text-center mb-6 pt-2">
            <div className="flex items-baseline justify-center gap-1.5 min-h-[48px]">
              <span className="font-mono text-4xl sm:text-5xl font-bold text-text-primary tracking-tight tabular-nums">
                €0
              </span>
              <span className="font-mono text-xs text-text-muted">
                {isPt ? "/ para sempre" : "/ forever"}
              </span>
            </div>
            <p className="text-[11px] font-mono text-text-muted mt-1">
              {isPt ? "Sem cartão de crédito necessário." : "No credit card required."}
            </p>
          </div>

          <div className="space-y-2.5 mb-6 bg-surface-container-low p-4 rounded-xl border border-outline-variant">
            {freeFeatures.map((feature, i) => (
              <div key={i} className="flex items-center gap-2.5 text-xs text-text-secondary">
                <span className="material-symbols-outlined text-[15px] text-text-muted shrink-0">check</span>
                <span>{feature}</span>
              </div>
            ))}
          </div>

          <Link
            href={user ? "/my-matches" : "/?auth=signup"}
            className="w-full py-3 px-6 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-text-primary font-medium text-xs tracking-wider uppercase border border-outline-variant transition-colors flex items-center justify-center"
          >
            {user
              ? isPt ? "Ir para os Meus Jogos" : "Go to My Matches"
              : isPt ? "Começar Gratuitamente" : "Start Free"}
          </Link>
        </div>

        {/* Pro Tier */}
        <div className="bg-surface-container border border-outline rounded-2xl p-6 sm:p-7 text-text-primary shadow-xl">
          <div className="text-center mb-6">
            <span className="inline-block text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-surface-container-high text-text-primary border border-outline-variant">
              {isPt ? "Organizador" : "Organizer"}
            </span>
            <h2 className="text-xl sm:text-2xl font-semibold text-text-primary tracking-tight mt-1.5">
              {isAlreadyPro
                ? isPt ? "O seu Plano Pro está Ativo" : "You Are On The Pro Plan"
                : "ScoreBoard Pro"}
            </h2>
            <p className="text-xs text-text-muted mt-1 leading-relaxed">
              {isPt
                ? "Desbloqueie torneios, fases de grupos, árbitros e sobreposições OBS."
                : "Unlock full tournament brackets, group stages, referee delegation, and broadcast overlays."}
            </p>
          </div>

          <ProPlanContent
            isGuest={!user}
            isAlreadyPro={isAlreadyPro}
            showManageBilling={isAlreadyPro}
          />
        </div>
      </div>

      <div className="mt-10 text-center">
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
