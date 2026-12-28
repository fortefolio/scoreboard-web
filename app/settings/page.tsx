"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation, getSportTranslation } from "@/lib/i18n";
import { setSoundEnabledPref, playSound } from "@/lib/feedback/sound";
import { Locale } from "@/lib/i18n/types";
import { openStripeBillingPortal } from "@/lib/stripe/billing";
import SelectField from "@/components/SelectField";
import SportIcon from "@/components/SportIcon";
import { SUPPORTED_SPORTS, type SportSlug } from "@/lib/sports";
import {
  buildDefaultPerSportPrefs,
  resolvePerSportPrefs,
  getSportNotifStatusLabel,
  type PerSportNotifMap,
  type SportNotifPref,
} from "@/lib/notifications/sportPrefs";
import { toast } from "sonner";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { validatePassword } from "@/lib/auth/passwordValidation";
import { DetailPageSkeleton } from "@/components/Skeleton";
import TwoFactorCard from "@/components/settings/TwoFactorCard";
import BrowserPushCard from "@/components/settings/BrowserPushCard";

type TabType = "profile" | "preferences" | "notifications" | "security" | "danger";

function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  testId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      data-testid={testId}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
        checked
          ? "bg-text-primary border-text-primary"
          : "bg-surface-container border-outline-variant"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 rounded-full transition-transform ${
          checked
            ? "translate-x-5 bg-surface-container-lowest"
            : "translate-x-1 bg-text-muted"
        }`}
      />
    </button>
  );
}

interface NotificationPreferences {
  enabled?: boolean;
  umpire_invited?: boolean;
  match_started?: boolean;
  match_ended?: boolean;
  tennis_padel_enabled?: boolean;
  tennis_padel_sets?: boolean;
  tennis_padel_games?: boolean;
  volleyball_enabled?: boolean;
  volleyball_sets?: boolean;
  volleyball_points?: boolean;
  football_enabled?: boolean;
  football_goals?: boolean;
  football_cards?: boolean;
  basketball_enabled?: boolean;
  basketball_points?: boolean;
  basketball_quarters?: boolean;
  // Legacy keys (read fallback)
  tennis_padel_granularity?: "none" | "set" | "game";
  volleyball_granularity?: "none" | "set" | "point";
  by_sport?: PerSportNotifMap;
}

interface UserPreferences {
  language?: Locale;
  default_sport?: string | null;
  haptics_enabled?: boolean;
  sound_enabled?: boolean;
  notifications?: NotificationPreferences;
}

export default function SettingsPage() {
  const { user, supabase, signOut } = useAuth();
  const { t, locale, setLocale } = useTranslation();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<TabType>("profile");
  const [loading, setLoading] = useState(true);

  // Profile Tab State
  const [username, setUsername] = useState("");
  const [initialUsername, setInitialUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [initialDisplayName, setInitialDisplayName] = useState("");
  const [subscriptionTier, setSubscriptionTier] = useState<string>("free");
  const [subDetails, setSubDetails] = useState<any>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Preferences Tab State
  const [selectedLanguage, setSelectedLanguage] = useState<Locale>(locale);
  const [defaultSport, setDefaultSport] = useState<string>("all");
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [notifAllEnabled, setNotifAllEnabled] = useState<boolean>(true);
  const [notifUmpireInvited, setNotifUmpireInvited] = useState<boolean>(true);
  const [notifMatchStarted, setNotifMatchStarted] = useState<boolean>(true);
  const [notifMatchEnded, setNotifMatchEnded] = useState<boolean>(true);
  const [notifBySport, setNotifBySport] = useState<PerSportNotifMap>(() => buildDefaultPerSportPrefs());
  const [expandedSportSlug, setExpandedSportSlug] = useState<SportSlug | null>(null);
  const [savingPreferences, setSavingPreferences] = useState(false);

  // Security Tab State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [exportingData, setExportingData] = useState(false);

  // Danger Zone Tab State
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const fetchUserProfile = async () => {
      try {
        let { data, error } = await supabase
          .from("users")
          .select("username, display_name, subscription_tier, preferences")
          .eq("id", user.id)
          .maybeSingle();

        if (error) {
          const fallback = await supabase
            .from("users")
            .select("username, subscription_tier")
            .eq("id", user.id)
            .maybeSingle();
          if (!fallback.error && fallback.data) {
            data = fallback.data as any;
            error = null;
          }
        }

        if (!error && data) {
          const userHandle = data.username || "";
          const userDisplay = data.display_name || userHandle;
          setUsername(userHandle);
          setInitialUsername(userHandle);
          setDisplayName(userDisplay);
          setInitialDisplayName(userDisplay);
          setSubscriptionTier(data.subscription_tier || "free");

          const prefs = (data.preferences || {}) as UserPreferences;
          if (prefs.language && (prefs.language === "en" || prefs.language === "pt")) {
            setSelectedLanguage(prefs.language);
          } else {
            setSelectedLanguage(locale);
          }
          setDefaultSport(prefs.default_sport || "all");
          setHapticsEnabled(prefs.haptics_enabled !== false);
          const nextSound = prefs.sound_enabled !== false;
          setSoundEnabled(nextSound);
          setSoundEnabledPref(nextSound);
          const notif = prefs.notifications || {};
          setNotifAllEnabled(notif.enabled !== false);
          setNotifUmpireInvited(notif.umpire_invited !== false);
          setNotifMatchStarted(notif.match_started !== false);
          setNotifMatchEnded(notif.match_ended !== false);
          setNotifBySport(resolvePerSportPrefs(notif));
        }

        const { data: subData } = await supabase.rpc("get_my_subscription");
        if (subData) {
          setSubDetails(subData);
          if (subData.tier) {
            setSubscriptionTier(subData.tier);
          }
        }
      } catch (e) {
        console.error("Error fetching settings:", e);
      } finally {
        setLoading(false);
      }
    };

    fetchUserProfile();

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("checkout") === "success") {
        toast.success(
          locale === "pt"
            ? "Bem-vindo ao ScoreBoard Pro Organizer!"
            : "Welcome to ScoreBoard Pro Organizer!"
        );
        window.history.replaceState({}, "", window.location.pathname);
      }
    }
  }, [user?.id, supabase, locale]);

  const handleOpenBillingPortal = async () => {
    try {
      setOpeningPortal(true);
      const url = await openStripeBillingPortal(supabase);
      window.location.href = url;
    } catch (err: any) {
      if (err?.message === "AUTH_REQUIRED") {
        toast.error(locale === "pt" ? "Inicie sessão primeiro" : "Please log in first");
        return;
      }
      console.error("Portal error:", err);
      toast.error(err.message || (locale === "pt" ? "Erro ao abrir portal de pagamentos" : "Error opening billing portal"));
    } finally {
      setOpeningPortal(false);
    }
  };

  // Tab 1: Handle Profile Save
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const trimmedUsername = username.trim().toLowerCase();
    const trimmedDisplayName = displayName.trim();

    if (!trimmedUsername) {
      toast.error(t("settings.profile.errorEmptyUsername"));
      return;
    }

    const usernameChanged = trimmedUsername !== initialUsername.toLowerCase();
    const displayNameChanged = trimmedDisplayName !== initialDisplayName;

    if (!usernameChanged && !displayNameChanged) {
      toast.info(locale === "pt" ? "Sem alterações para guardar" : "No changes to save");
      return;
    }

    setSavingProfile(true);
    try {
      if (usernameChanged) {
        const { data: existingUser, error: checkError } = await supabase
          .from("users")
          .select("id")
          .ilike("username", trimmedUsername)
          .neq("id", user.id)
          .maybeSingle();

        if (checkError) {
          console.warn("Could not verify unique username:", checkError.message);
        }

        if (existingUser) {
          toast.error(t("settings.profile.errorUsernameTaken"));
          setSavingProfile(false);
          return;
        }
      }

      const { error } = await supabase
        .from("users")
        .update({
          username: trimmedUsername,
          display_name: trimmedDisplayName || trimmedUsername,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);

      if (error) {
        toast.error(`${locale === "pt" ? "Erro ao atualizar perfil" : "Failed to update profile"}: ${error.message}`);
      } else {
        setInitialUsername(trimmedUsername);
        setUsername(trimmedUsername);
        setInitialDisplayName(trimmedDisplayName || trimmedUsername);
        setDisplayName(trimmedDisplayName || trimmedUsername);
        toast.success(t("settings.profile.success"));
      }
    } catch {
      toast.error(locale === "pt" ? "Erro inesperado ao guardar o perfil." : "An unexpected error occurred while saving profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  // Tab 2: Handle Preferences Save
  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSavingPreferences(true);
    try {
      const updatedPrefs: UserPreferences = {
        language: selectedLanguage,
        default_sport: defaultSport === "all" ? null : defaultSport,
        haptics_enabled: hapticsEnabled,
        sound_enabled: soundEnabled,
        notifications: {
          enabled: notifAllEnabled,
          umpire_invited: notifUmpireInvited,
          match_started: notifMatchStarted,
          match_ended: notifMatchEnded,
          by_sport: notifBySport,
        },
      };

      const { error } = await supabase
        .from("users")
        .update({
          preferences: updatedPrefs,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);

      if (error) {
        toast.error(`${locale === "pt" ? "Erro ao guardar preferências" : "Failed to save preferences"}: ${error.message}`);
      } else {
        setLocale(selectedLanguage);
        toast.success(t("settings.preferences.saved"));
      }
    } catch {
      toast.error(locale === "pt" ? "Erro ao atualizar preferências." : "Error updating preferences.");
    } finally {
      setSavingPreferences(false);
    }
  };

  const hasPasswordIdentity =
    !user?.identities ||
    user.identities.length === 0 ||
    user.identities.some((id) => id.provider === "email");

  // Tab 3: Handle Password Update
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (hasPasswordIdentity && !currentPassword) {
      toast.error(t("settings.security.currentPasswordRequired"));
      return;
    }

    setSavingPassword(true);
    try {
      if (hasPasswordIdentity && user.email) {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });

        if (authError) {
          toast.error(t("settings.security.currentPasswordIncorrect"));
          setSavingPassword(false);
          return;
        }
      }

      const passwordValidation = validatePassword(newPassword);
      if (!passwordValidation.isValid) {
        toast.error(t("settings.security.passwordLength"));
        setSavingPassword(false);
        return;
      }

      if (newPassword !== confirmPassword) {
        toast.error(t("settings.security.passwordMismatch"));
        setSavingPassword(false);
        return;
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });

      if (error) {
        toast.error(error.message);
      } else {
        await supabase.auth.signOut({ scope: "others" });
        toast.success(t("settings.security.passwordUpdated"));
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch {
      toast.error(locale === "pt" ? "Erro ao atualizar palavra-passe." : "Error updating password.");
    } finally {
      setSavingPassword(false);
    }
  };

  // Tab 3: Handle GDPR Data Portability Export
  const handleExportData = async () => {
    if (!user) return;

    setExportingData(true);
    try {
      const { data, error } = await supabase.rpc("export_user_data");

      if (error) {
        toast.error(`${locale === "pt" ? "Erro na exportação" : "Export failed"}: ${error.message}`);
        return;
      }

      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(data, null, 2))}`;
      const downloadAnchor = document.createElement("a");
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      downloadAnchor.setAttribute("href", jsonString);
      downloadAnchor.setAttribute("download", `scoreboard-data-export-${timestamp}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      toast.success(t("settings.security.exportSuccess"));
    } catch {
      toast.error(locale === "pt" ? "Falha ao gerar exportação de dados." : "Failed to generate data export.");
    } finally {
      setExportingData(false);
    }
  };

  // Tab 4: Handle Account Deletion (GDPR Article 17)
  const handleDeleteAccount = async () => {
    if (!user) return;
    setDeleteErrorMessage(null);

    if (deleteConfirmation.trim().toUpperCase() !== "DELETE") {
      setDeleteErrorMessage(locale === "pt" ? "Por favor escreve DELETE para confirmar." : "Please type DELETE to confirm.");
      return;
    }

    setIsDeleting(true);
    try {
      const { error } = await supabase.functions.invoke("delete-account");

      if (error) {
        let message = error.message;
        try {
          const body = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
          if (body?.error) message = body.error;
        } catch {
          // keep default error.message
        }
        setDeleteErrorMessage(message);
        toast.error(message);
        setIsDeleting(false);
        return;
      }

      toast.success(t("settings.danger.deleteSuccess"));
      await signOut();
      router.push("/");
    } catch (e: any) {
      const msg = e?.message || (locale === "pt" ? "Erro ao eliminar conta." : "Error deleting account.");
      setDeleteErrorMessage(msg);
      toast.error(msg);
      setIsDeleting(false);
    }
  };

  if (loading) {
    return <DetailPageSkeleton />;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background text-text-primary flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-xl font-semibold mb-2">Access Restricted</h1>
        <p className="text-text-muted mb-6 text-xs">Please sign in to access your account settings.</p>
        <Link
          href="/"
          className="bg-text-primary text-surface-container-lowest px-5 py-2 rounded-lg font-medium text-xs hover:bg-white transition-colors"
        >
          Return Home
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-text-primary font-sans py-6 sm:py-8 px-4 sm:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Navigation Breadcrumb / Back Link */}
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[16px] leading-none">arrow_back</span>
            <span>{locale === "pt" ? "Voltar ao Início" : "Back to Home"}</span>
          </Link>
        </div>

        {/* Page Header */}
        <header className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text-primary">
            {t("settings.title")}
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            {t("settings.subtitle")}
          </p>
        </header>

        {/* Tab Selection Bar (sticky on scroll) */}
        <div
          data-testid="settings-tabs-bar"
          className="sticky top-16 z-20 flex bg-surface-container-low/95 backdrop-blur-md p-1 rounded-xl border border-outline-variant mb-8 overflow-x-auto no-scrollbar gap-1 max-w-full"
        >
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "profile"
                ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            {t("settings.tabs.profile")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("preferences")}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "preferences"
                ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            {t("settings.tabs.preferences")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("notifications")}
            data-testid="settings-tab-notifications"
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "notifications"
                ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            {t("settings.notifications.title")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("security")}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "security"
                ? "bg-surface-container text-text-primary border border-outline-variant shadow-sm"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            {t("settings.tabs.security")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("danger")}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "danger"
                ? "bg-error/15 text-error border border-error/30 shadow-sm"
                : "text-text-muted hover:text-error"
            }`}
          >
            {t("settings.tabs.danger")}
          </button>
        </div>

        {/* TAB 1: Profile & Identity */}
        {activeTab === "profile" && (
          <div className="bg-surface-container rounded-2xl p-6 sm:p-8 border border-outline-variant">
            <h2 className="text-lg font-semibold text-text-primary mb-1">{t("settings.tabs.profile")}</h2>
            <p className="text-xs text-text-muted mb-6">
              {locale === "pt"
                ? "Gere o teu identificador público e informações visíveis em torneios e tabelas classificativas."
                : "Manage your public handle and display information visible across tournaments and scoreboards."}
            </p>

            <form onSubmit={handleSaveProfile} className="space-y-5">
              {/* Email Address (View only) */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {t("settings.profile.email")}
                </label>
                <input
                  type="email"
                  disabled
                  value={user?.email || ""}
                  className="w-full px-3.5 py-2.5 bg-surface-container-high rounded-lg border border-outline-variant text-text-muted font-medium text-xs opacity-60 cursor-not-allowed"
                />
                <p className="text-[11px] text-text-muted mt-1">{t("settings.profile.emailNotice")}</p>
              </div>

              {/* Username */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {t("settings.profile.username")}
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t("settings.profile.usernamePlaceholder")}
                  className="w-full px-3.5 py-2.5 bg-surface-container-high rounded-lg border border-outline-variant text-text-primary font-medium text-xs outline-none focus:border-outline transition-colors"
                />
              </div>

              {/* Display Name */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {t("settings.profile.displayName")}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t("settings.profile.displayNamePlaceholder")}
                  className="w-full px-3.5 py-2.5 bg-surface-container-high rounded-lg border border-outline-variant text-text-primary font-medium text-xs outline-none focus:border-outline transition-colors"
                />
              </div>

              {/* Subscription Tier */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {t("settings.profile.tier")}
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 bg-surface-container-high rounded-lg border border-outline-variant">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        subscriptionTier === "pro" ? "bg-emerald-400" : "bg-text-muted"
                      }`}
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-text-primary">
                        {subscriptionTier === "pro"
                          ? locale === "pt"
                            ? "Plano Pro"
                            : "Pro Plan"
                          : locale === "pt"
                          ? "Plano Gratuito"
                          : "Free Plan"}
                      </span>
                      <span className="block text-[11px] text-text-muted truncate">
                        {subscriptionTier === "free"
                          ? locale === "pt"
                            ? "Torneios, quadros e overlays disponíveis no Pro"
                            : "Unlock tournament brackets, umpires & overlays"
                          : subDetails?.cancel_at_period_end && subDetails?.current_period_end
                          ? `${locale === "pt" ? "Cancela a" : "Cancels on"} ${new Date(
                              subDetails.current_period_end
                            ).toLocaleDateString()}`
                          : subDetails?.provider === "voucher" && subDetails.current_period_end
                          ? `${locale === "pt" ? "Ativo via voucher até" : "Active via voucher until"} ${new Date(
                              subDetails.current_period_end
                            ).toLocaleDateString()}`
                          : subDetails?.provider === "apple" ||
                            subDetails?.provider === "google" ||
                            subDetails?.provider === "revenuecat"
                          ? locale === "pt"
                            ? "Subscrito via App Store / Google Play"
                            : "Subscribed via App Store / Google Play"
                          : locale === "pt"
                          ? "Todas as ferramentas de torneios e arbitragem ativas"
                          : "Full tournament and referee tools unlocked"}
                      </span>
                    </div>
                  </div>

                  {subscriptionTier === "free" ? (
                    <button
                      type="button"
                      onClick={() => setShowUpgradeModal(true)}
                      className="bg-surface-container hover:bg-surface-container-highest border border-outline-variant text-text-primary text-xs font-medium px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      {locale === "pt" ? "Aderir ao Pro" : "Upgrade to Pro"}
                    </button>
                  ) : subDetails?.provider === "stripe" ? (
                    <button
                      type="button"
                      onClick={handleOpenBillingPortal}
                      disabled={openingPortal}
                      className="bg-surface-container hover:bg-surface-container-highest border border-outline-variant text-text-primary text-xs font-medium px-3 py-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {openingPortal
                        ? locale === "pt"
                          ? "A abrir..."
                          : "Opening..."
                        : locale === "pt"
                        ? "Gerir faturação"
                        : "Manage billing"}
                    </button>
                  ) : subDetails?.provider === "voucher" ? (
                    <button
                      type="button"
                      onClick={() => setShowUpgradeModal(true)}
                      className="bg-surface-container hover:bg-surface-container-highest border border-outline-variant text-text-secondary hover:text-text-primary text-xs font-medium px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      {locale === "pt" ? "Resgatar voucher" : "Redeem voucher"}
                    </button>
                  ) : subDetails?.provider === "apple" ||
                    subDetails?.provider === "google" ||
                    subDetails?.provider === "revenuecat" ? (
                    <span className="text-[11px] text-text-muted shrink-0">
                      {locale === "pt" ? "Gerir na loja" : "Manage in store"}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="bg-text-primary hover:bg-white text-surface-container-lowest px-5 py-2.5 rounded-lg font-medium text-xs transition-colors disabled:opacity-40 cursor-pointer"
                >
                  {savingProfile ? t("settings.profile.saving") : t("settings.profile.saveChanges")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 2: Preferences */}
        {activeTab === "preferences" && (
          <div className="bg-surface-container rounded-2xl p-6 sm:p-8 border border-outline-variant">
            <h2 className="text-lg font-semibold text-text-primary mb-1">{t("settings.preferences.title")}</h2>
            <p className="text-xs text-text-muted mb-6">{t("settings.preferences.description")}</p>

            <form onSubmit={handleSavePreferences} className="space-y-5">
              {/* Language Selection */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {t("settings.preferences.language")}
                </label>
                <div className="grid grid-cols-2 gap-3 max-w-md">
                  <button
                    type="button"
                    onClick={() => setSelectedLanguage("en")}
                    className={`p-3 rounded-lg border flex items-center justify-between transition-colors cursor-pointer text-xs font-medium ${
                      selectedLanguage === "en"
                        ? "border-outline-variant bg-surface-container-high text-text-primary shadow-sm"
                        : "border-outline-variant bg-surface-container text-text-muted hover:text-text-primary"
                    }`}
                  >
                    <span>English</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container-highest text-text-muted">EN</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedLanguage("pt")}
                    className={`p-3 rounded-lg border flex items-center justify-between transition-colors cursor-pointer text-xs font-medium ${
                      selectedLanguage === "pt"
                        ? "border-outline-variant bg-surface-container-high text-text-primary shadow-sm"
                        : "border-outline-variant bg-surface-container text-text-muted hover:text-text-primary"
                    }`}
                  >
                    <span>Português</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container-highest text-text-muted">PT</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedLanguage("es")}
                    className={`p-3 rounded-lg border flex items-center justify-between transition-colors cursor-pointer text-xs font-medium ${
                      selectedLanguage === "es"
                        ? "border-outline-variant bg-surface-container-high text-text-primary shadow-sm"
                        : "border-outline-variant bg-surface-container text-text-muted hover:text-text-primary"
                    }`}
                  >
                    <span>Español</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container-highest text-text-muted">ES</span>
                  </button>
                </div>
              </div>

              {/* Default Sport Filter */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {t("settings.preferences.defaultSport")}
                </label>
                <SelectField
                  value={defaultSport}
                  onChange={setDefaultSport}
                  className="w-full max-w-md"
                  options={[
                    { value: "all", label: t("settings.preferences.allSports") },
                    ...SUPPORTED_SPORTS.map((s) => ({
                      value: s.slug,
                      label: t(`sports.${s.i18nKey}`),
                    })),
                  ]}
                />
              </div>

              {/* Sound Feedback */}
              <div>
                <div className="flex items-center justify-between max-w-md p-3.5 bg-surface-container-high rounded-lg border border-outline-variant">
                  <div>
                    <span className="block text-xs font-medium text-text-primary">
                      {t("settings.preferences.soundEffects")}
                    </span>
                    <span className="block text-[11px] text-text-muted mt-0.5">
                      {t("settings.preferences.soundDesc")}
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={soundEnabled}
                    onChange={(val) => {
                      setSoundEnabled(val);
                      setSoundEnabledPref(val);
                      if (val) playSound("chime");
                    }}
                    ariaLabel={t("settings.preferences.soundEffects")}
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingPreferences}
                  className="bg-text-primary hover:bg-white text-surface-container-lowest px-5 py-2.5 rounded-lg font-medium text-xs transition-colors disabled:opacity-40 cursor-pointer"
                >
                  {savingPreferences ? t("settings.profile.saving") : t("settings.preferences.savePreferences")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 2b: Notifications */}
        {activeTab === "notifications" && (
          <div className="bg-surface-container rounded-2xl p-6 sm:p-8 border border-outline-variant" data-testid="web-notification-settings">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-semibold text-text-primary mb-1">{t("settings.notifications.title")}</h2>
                <p className="text-xs text-text-muted">
                  {locale === "pt"
                    ? "Escolhe quais os alertas globais e por modalidade que pretendes receber."
                    : "Choose which global and sport-specific alerts you want to receive."}
                </p>
              </div>
              <ToggleSwitch
                checked={notifAllEnabled}
                onChange={setNotifAllEnabled}
                ariaLabel={t("settings.notifications.allEnabled")}
                testId="web-notif-switch-all"
              />
            </div>

            <BrowserPushCard supabase={supabase} userId={user.id} locale={locale} />

            <form onSubmit={handleSavePreferences} className="space-y-6">
              <div
                className={`space-y-6 transition-opacity ${
                  notifAllEnabled ? "" : "opacity-45 pointer-events-none"
                }`}
              >
              {/* Global / Generic Notifications */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  {t("settings.notifications.generalTitle")}
                </p>

                <div className="flex items-center justify-between gap-4 p-3.5 bg-surface-container-high rounded-lg border border-outline-variant">
                  <div>
                    <span className="block text-xs font-medium text-text-primary">
                      {t("settings.notifications.umpireInvited")}
                    </span>
                    <span className="block text-[11px] text-text-muted mt-0.5">
                      {t("settings.notifications.umpireInvitedDesc")}
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={notifUmpireInvited}
                    onChange={setNotifUmpireInvited}
                    ariaLabel={t("settings.notifications.umpireInvited")}
                    testId="web-notif-switch-umpire"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 p-3.5 bg-surface-container-high rounded-lg border border-outline-variant">
                  <div>
                    <span className="block text-xs font-medium text-text-primary">
                      {t("settings.notifications.matchStarted")}
                    </span>
                    <span className="block text-[11px] text-text-muted mt-0.5">
                      {t("settings.notifications.matchStartedDesc")}
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={notifMatchStarted}
                    onChange={setNotifMatchStarted}
                    ariaLabel={t("settings.notifications.matchStarted")}
                    testId="web-notif-switch-started"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 p-3.5 bg-surface-container-high rounded-lg border border-outline-variant">
                  <div>
                    <span className="block text-xs font-medium text-text-primary">
                      {t("settings.notifications.matchEnded")}
                    </span>
                    <span className="block text-[11px] text-text-muted mt-0.5">
                      {t("settings.notifications.matchEndedDesc")}
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={notifMatchEnded}
                    onChange={setNotifMatchEnded}
                    ariaLabel={t("settings.notifications.matchEnded")}
                    testId="web-notif-switch-ended"
                  />
                </div>
              </div>

              {/* Sport-Specific Notifications */}
              <div className="space-y-4 pt-2 border-t border-outline-variant">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted pt-2">
                  {t("settings.notifications.sportSpecificTitle")}
                </p>

                <div className="space-y-2">
                  {SUPPORTED_SPORTS.map((s) => {
                    const pref = notifBySport[s.slug];
                    const isExpanded = expandedSportSlug === s.slug;
                    const status = getSportNotifStatusLabel(pref, s.scoringModel, locale);
                    const updateSportPref = (patch: Partial<SportNotifPref>) => {
                      setNotifBySport((prev) => ({
                        ...prev,
                        [s.slug]: { ...prev[s.slug], ...patch },
                      }));
                    };

                    const subRows =
                      s.scoringModel === "racket_games"
                        ? [
                            {
                              key: "sets" as const,
                              label: t("settings.notifications.tennisPadelSets"),
                              desc: t("settings.notifications.tennisPadelSetsDesc"),
                              value: Boolean(pref.sets),
                            },
                            {
                              key: "games" as const,
                              label: t("settings.notifications.tennisPadelGames"),
                              desc: t("settings.notifications.tennisPadelGamesDesc"),
                              value: Boolean(pref.games),
                            },
                          ]
                        : s.scoringModel === "rally_sets"
                        ? [
                            {
                              key: "sets" as const,
                              label: t("settings.notifications.volleyballSets"),
                              desc: t("settings.notifications.volleyballSetsDesc"),
                              value: Boolean(pref.sets),
                            },
                            {
                              key: "points" as const,
                              label: t("settings.notifications.volleyballPoints"),
                              desc: t("settings.notifications.volleyballPointsDesc"),
                              value: Boolean(pref.points),
                            },
                          ]
                        : s.scoringModel === "goals"
                        ? [
                            {
                              key: "goals" as const,
                              label: t("settings.notifications.footballGoals"),
                              desc: t("settings.notifications.footballGoalsDesc"),
                              value: Boolean(pref.goals),
                            },
                            {
                              key: "cards" as const,
                              label: t("settings.notifications.footballCards"),
                              desc: t("settings.notifications.footballCardsDesc"),
                              value: Boolean(pref.cards),
                            },
                          ]
                        : [
                            {
                              key: "points" as const,
                              label: t("settings.notifications.basketballPoints"),
                              desc: t("settings.notifications.basketballPointsDesc"),
                              value: Boolean(pref.points),
                            },
                            {
                              key: "quarters" as const,
                              label: t("settings.notifications.basketballQuarters"),
                              desc: t("settings.notifications.basketballQuartersDesc"),
                              value: Boolean(pref.quarters),
                            },
                          ];

                    return (
                      <div
                        key={s.slug}
                        className="rounded-xl border border-outline-variant overflow-hidden bg-surface-container-low"
                      >
                        <button
                          type="button"
                          data-testid={`web-notif-accordion-${s.slug}`}
                          onClick={() => setExpandedSportSlug(isExpanded ? null : s.slug)}
                          className={`w-full px-4 py-3 flex items-center justify-between gap-4 cursor-pointer transition-colors text-left ${
                            isExpanded
                              ? "bg-surface-container-high"
                              : "bg-surface-container-low hover:bg-surface-container-high/60"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-5 flex items-center justify-center shrink-0 text-text-muted">
                              <SportIcon sport={s.value} className="text-[16px]" />
                            </span>
                            <span className="text-xs font-medium text-text-primary truncate">
                              {getSportTranslation(s.value, t)}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-[11px] font-medium tabular-nums ${
                                status.active ? "text-text-secondary" : "text-text-muted"
                              }`}
                            >
                              {status.label}
                            </span>
                            <span className="material-symbols-outlined text-[16px] text-text-muted">
                              {isExpanded ? "expand_more" : "chevron_right"}
                            </span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-4 py-1 divide-y divide-outline-variant/60 border-t border-outline-variant">
                            <div className="flex items-center justify-between gap-4 py-3">
                              <span className="block text-xs font-medium text-text-primary">
                                {locale === "pt" ? "Ativar alertas" : "Enable alerts"}
                              </span>
                              <ToggleSwitch
                                checked={pref.enabled}
                                onChange={(val) => updateSportPref({ enabled: val })}
                                ariaLabel={`${getSportTranslation(s.value, t)} alerts`}
                                testId={`web-notif-switch-${s.slug}-enabled`}
                              />
                            </div>
                            <div
                              className={`divide-y divide-outline-variant/60 transition-opacity ${
                                pref.enabled ? "" : "opacity-45 pointer-events-none"
                              }`}
                            >
                              {subRows.map((sub) => (
                                <div key={sub.key} className="flex items-center justify-between gap-4 py-3">
                                  <div>
                                    <span className="block text-xs font-medium text-text-primary">
                                      {sub.label}
                                    </span>
                                    <span className="block text-[11px] text-text-muted">
                                      {sub.desc}
                                    </span>
                                  </div>
                                  <ToggleSwitch
                                    checked={sub.value}
                                    onChange={(val) => updateSportPref({ [sub.key]: val })}
                                    ariaLabel={sub.label}
                                    testId={`web-notif-switch-${s.slug}-${sub.key}`}
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingPreferences}
                  data-testid="web-save-notif-prefs-btn"
                  className="bg-text-primary hover:bg-white text-surface-container-lowest px-5 py-2.5 rounded-lg font-medium text-xs transition-colors disabled:opacity-40 cursor-pointer"
                >
                  {savingPreferences ? t("settings.profile.saving") : t("settings.preferences.savePreferences")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: Security & Credentials */}
        {activeTab === "security" && (
          <div className="space-y-6">
            {/* Change Password Card */}
            <div className="bg-surface-container rounded-2xl p-6 sm:p-8 border border-outline-variant">
              <h2 className="text-lg font-semibold text-text-primary mb-1">{t("settings.security.changePassword")}</h2>
              <p className="text-xs text-text-muted mb-6">
                {locale === "pt"
                  ? "Atualiza as tuas credenciais de início de sessão de forma segura."
                  : "Update your login credentials securely."}
              </p>

              <form onSubmit={handleUpdatePassword} className="space-y-4 max-w-md">
                {hasPasswordIdentity && (
                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1.5">
                      {t("settings.security.currentPassword")}
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full px-3.5 py-2.5 bg-surface-container-high rounded-lg border border-outline-variant text-text-primary font-medium text-xs outline-none focus:border-outline transition-colors"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">
                    {t("settings.security.newPassword")}
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full px-3.5 py-2.5 bg-surface-container-high rounded-lg border border-outline-variant text-text-primary font-medium text-xs outline-none focus:border-outline transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">
                    {t("settings.security.confirmPassword")}
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full px-3.5 py-2.5 bg-surface-container-high rounded-lg border border-outline-variant text-text-primary font-medium text-xs outline-none focus:border-outline transition-colors"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="bg-text-primary hover:bg-white text-surface-container-lowest px-5 py-2.5 rounded-lg font-medium text-xs transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    {savingPassword ? t("settings.profile.saving") : t("settings.security.updatePassword")}
                  </button>
                </div>
              </form>
            </div>

            {/* Two-Factor Authentication (2FA) Card */}
            <TwoFactorCard supabase={supabase} locale={locale} />

            {/* GDPR Data Portability Card */}
            <div className="bg-surface-container rounded-2xl p-6 sm:p-8 border border-outline-variant">
              <h2 className="text-lg font-semibold text-text-primary mb-1">{t("settings.security.exportTitle")}</h2>
              <p className="text-xs text-text-muted mb-5 leading-relaxed max-w-2xl">
                {t("settings.security.exportDesc")}
              </p>

              <button
                type="button"
                onClick={handleExportData}
                disabled={exportingData}
                className="bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-text-primary px-4 py-2.5 rounded-lg font-medium text-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                {exportingData ? t("settings.security.exporting") : t("settings.security.downloadData")}
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: Danger Zone */}
        {activeTab === "danger" && (
          <div className="bg-error/5 border border-error/20 rounded-2xl p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-error mb-1">{t("settings.danger.title")}</h2>
            <p className="text-xs text-text-muted mb-2 leading-relaxed max-w-2xl">
              {t("settings.danger.deleteWarning")}
            </p>
            <p className="text-xs text-error font-medium mb-5 max-w-2xl">
              {t("settings.danger.deleteConsequence")}
            </p>

            {deleteErrorMessage && (
              <div className="p-3 mb-5 rounded-lg bg-error/10 border border-error/20 text-error text-xs font-medium">
                {deleteErrorMessage}
              </div>
            )}

            <div className="max-w-md space-y-4">
              <label className="block text-xs font-medium text-text-secondary">
                {t("settings.danger.confirmPrompt")}
              </label>
              <input
                type="text"
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                placeholder="DELETE"
                className="w-full px-3.5 py-2.5 bg-surface-container-high rounded-lg border border-error/30 text-text-primary font-mono text-xs outline-none focus:border-error transition-colors"
              />

              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={isDeleting || deleteConfirmation.trim().toUpperCase() !== "DELETE"}
                className="bg-error hover:bg-error/90 text-white px-5 py-2.5 rounded-lg font-medium text-xs transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                {isDeleting ? t("settings.danger.deleting") : t("settings.danger.confirmButton")}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* UPGRADE / PAYWALL MODAL */}
      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        isAlreadyPro={subscriptionTier === "pro"}
        onSuccess={() => {
          setSubscriptionTier("pro");
        }}
      />
    </div>
  );
}
