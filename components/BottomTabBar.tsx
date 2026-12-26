"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation } from "@/lib/i18n/LanguageContext";
import SportIcon from "@/components/SportIcon";

export default function BottomTabBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { t, locale } = useTranslation();

  // Hide on overlay, scoreboard, and guest landing page
  if (
    pathname?.includes("/overlay") ||
    pathname?.includes("/scoreboard") ||
    (!user && pathname === "/")
  ) {
    return null;
  }

  const isHome = pathname === "/";
  const activeTab = isHome ? (searchParams.get("tab") || "matches") : null;
  const isMatchesActive = isHome && activeTab === "matches";
  const isTournamentsActive = isHome && activeTab === "tournaments";
  const isFollowingActive = isHome && activeTab === "following";
  const isMyEventsActive =
    pathname === "/my-matches" ||
    pathname === "/my-tournaments" ||
    pathname === "/umpire-matches";
  const isSettingsActive = pathname?.startsWith("/settings");

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#0b0d14]/95 backdrop-blur-md border-t border-outline-variant px-2 py-1 safe-area-bottom"
    >
      <div className="flex items-center justify-around max-w-md mx-auto">
        {/* Matches Tab */}
        <Link
          href="/?tab=matches"
          scroll={false}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-lg transition-colors ${
            isMatchesActive
              ? "text-text-primary"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          <SportIcon sport="Tennis" className="text-[20px]" />
          <span className="text-[10px] font-medium tracking-tight mt-0.5">
            {t("nav.matches")}
          </span>
          {isMatchesActive && (
            <span className="w-1 h-1 rounded-full bg-text-primary mt-0.5" />
          )}
        </Link>

        {/* Tournaments Tab */}
        <Link
          href="/?tab=tournaments"
          scroll={false}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-lg transition-colors ${
            isTournamentsActive
              ? "text-text-primary"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">emoji_events</span>
          <span className="text-[10px] font-medium tracking-tight mt-0.5">
            {t("nav.tournaments")}
          </span>
          {isTournamentsActive && (
            <span className="w-1 h-1 rounded-full bg-text-primary mt-0.5" />
          )}
        </Link>

        {/* Following Tab */}
        <Link
          href="/?tab=following"
          scroll={false}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-lg transition-colors ${
            isFollowingActive
              ? "text-text-primary"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">star</span>
          <span className="text-[10px] font-medium tracking-tight mt-0.5">
            {t("nav.following")}
          </span>
          {isFollowingActive && (
            <span className="w-1 h-1 rounded-full bg-text-primary mt-0.5" />
          )}
        </Link>

        {/* My Events Tab */}
        <Link
          href={user ? "/my-matches" : "/?auth=login"}
          prefetch={false}
          scroll={false}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-lg transition-colors ${
            isMyEventsActive
              ? "text-text-primary"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">calendar_today</span>
          <span className="text-[10px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
            {locale === "pt" ? "Eventos" : "My Events"}
          </span>
          {isMyEventsActive && (
            <span className="w-1 h-1 rounded-full bg-text-primary mt-0.5" />
          )}
        </Link>

        {/* Settings Tab */}
        <Link
          href={user ? "/settings" : "/?auth=login"}
          prefetch={false}
          scroll={false}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-lg transition-colors ${
            isSettingsActive
              ? "text-text-primary"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">person</span>
          <span className="text-[10px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
            {t("nav.settings")}
          </span>
          {isSettingsActive && (
            <span className="w-1 h-1 rounded-full bg-text-primary mt-0.5" />
          )}
        </Link>
      </div>
    </nav>
  );
}
