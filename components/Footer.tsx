"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/lib/i18n/LanguageContext";
import pkg from "../package.json";

export default function Footer() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const [currentYear, setCurrentYear] = useState(2026);

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());
  }, []);

  // Hide footer on transparent live broadcast overlays
  if (pathname?.includes("/overlay") || pathname?.includes("/scoreboard")) {
    return null;
  }

  return (
    <footer className="w-full mt-auto border-t border-outline-variant bg-surface-container-lowest/60 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Brand Lockup */}
          <div className="flex flex-col items-center md:items-start">
            <Link
              href="/"
              className="inline-flex flex-col items-end hover:opacity-80 transition-opacity"
            >
              <span className="text-2xl font-digital-logo text-text-primary tracking-tighter leading-none">
                SCORE:BOARD
              </span>
              <span className="font-sans text-[10px] font-medium tracking-[0.12em] text-text-muted leading-none mt-1">
                skorbrd.com
              </span>
            </Link>
          </div>

          {/* Quick Nav Links */}
          <nav aria-label="Footer Navigation" className="flex flex-wrap items-center justify-center gap-6 text-xs text-text-secondary">
            <Link
              href="/"
              className="hover:text-text-primary transition-colors"
            >
              {t("footer.matches")}
            </Link>
            <Link
              href="/?tab=tournaments"
              className="hover:text-text-primary transition-colors"
            >
              {t("footer.tournaments")}
            </Link>
            <Link
              href="/pricing"
              className="hover:text-text-primary transition-colors"
            >
              {t("footer.pricing")}
            </Link>
            <Link
              href="/terms"
              prefetch={false}
              className="hover:text-text-primary transition-colors"
            >
              {t("footer.terms")}
            </Link>
          </nav>

          {/* Tagline & Copyright */}
          <div className="flex flex-col items-center md:items-end gap-1 text-center md:text-right">
            <p className="text-xs text-text-muted">
              {t("footer.tagline")}
            </p>
            <p className="font-mono text-[11px] text-text-tertiary">
              © {currentYear} ScoreBoard · {t("footer.allRightsReserved")} · v{pkg.version}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
