"use client";

import Link from "next/link";
import Image from "next/image";
import { useTranslation } from "@/lib/i18n";

export default function NotFoundView() {
  const { locale } = useTranslation();
  const isPt = locale === "pt";

  const copy = isPt
    ? {
        status: "Fora de jogo",
        title: "Esta página saiu das quatro linhas",
        description:
          "O jogo, torneio ou ligação que procura já terminou, foi movido ou nunca entrou em campo.",
        primaryCta: "Ver jogos em direto",
        secondaryCta: "Explorar torneios",
        periodLabel: "Resultado",
        codeLabel: "ERRO",
      }
    : {
        status: "Out of bounds",
        title: "This page is off the court",
        description:
          "The match, tournament, or link you are looking for has ended, moved, or never existed.",
        primaryCta: "Back to live feeds",
        secondaryCta: "Browse tournaments",
        periodLabel: "Status",
        codeLabel: "ERR",
      };

  return (
    <div
      data-not-found="true"
      className="relative min-h-[calc(100dvh-140px)] flex items-center justify-center px-6 py-16 overflow-hidden bg-background text-on-background"
    >
      {/* Subtle courtside atmosphere */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <Image
          src="/backgrounds/hero-courtside.webp"
          alt=""
          fill
          priority
          unoptimized
          className="object-cover object-center opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/80 to-background" />
      </div>

      {/* Main scoreboard card */}
      <div className="relative z-10 w-full max-w-xl rounded-2xl bg-surface-container/95 border border-outline-variant p-6 sm:p-10">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 pb-5 mb-7 border-b border-outline-variant">
          <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
            <span className="w-2 h-2 rounded-full bg-error shrink-0" />
            <span>{copy.status}</span>
          </div>
          <span className="text-xs font-medium text-text-muted">
            {copy.periodLabel}: 404
          </span>
        </div>

        {/* Recessed LED 404 readout */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-8" aria-label="404">
          {["4", "0", "4"].map((digit, idx) => (
            <div
              key={idx}
              className="flex flex-col items-center justify-center h-24 sm:h-32 rounded-xl bg-surface-container-lowest border border-outline-variant"
            >
              <span className="font-digital text-6xl sm:text-8xl leading-none tracking-wider text-on-background select-none">
                {digit}
              </span>
            </div>
          ))}
        </div>

        {/* Copy & actions */}
        <div className="text-center max-w-md mx-auto">
          <p className="text-xs font-medium text-text-muted mb-2">
            {copy.codeLabel} · 404
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-on-background mb-3">
            {copy.title}
          </h1>
          <p className="text-sm text-text-secondary leading-relaxed mb-8">
            {copy.description}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-on-background text-background hover:opacity-90 text-sm font-medium transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0"
                aria-hidden="true"
              >
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M12 5v14" />
                <path d="M7 10h2v4H7z" />
                <path d="M15 10h2v4h-2z" />
              </svg>
              <span>{copy.primaryCta}</span>
            </Link>
            <Link
              href="/?tab=tournaments"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-background border border-outline-variant text-sm font-medium transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0"
                aria-hidden="true"
              >
                <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                <path d="M4 22h16" />
                <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
              </svg>
              <span>{copy.secondaryCta}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
