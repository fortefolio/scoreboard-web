"use client";

import Link from "next/link";
import { useTranslation } from "@/lib/i18n/LanguageContext";

export default function TermsPage() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-background text-text-primary font-sans py-6 sm:py-8 px-4 sm:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Navigation / Header */}
        <div className="flex items-center mb-6 pb-4 border-b border-outline-variant">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[16px] leading-none">arrow_back</span>
            <span>{t("termsPage.backToScoreboard")}</span>
          </Link>
        </div>

        {/* Title & Meta */}
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-semibold text-text-primary tracking-tight">
            {t("termsPage.title")}
          </h1>
          <p className="text-xs text-text-muted mt-1.5">
            {t("termsPage.meta")}
          </p>
        </div>

        {/* Legal Body */}
        <div className="bg-surface-container border border-outline-variant rounded-2xl p-6 sm:p-8 space-y-8 text-xs sm:text-sm leading-relaxed text-text-secondary">
          {/* Section 1 */}
          <section>
            <h2 className="text-base sm:text-lg font-semibold text-text-primary mb-2 flex items-center gap-2">
              <span className="font-mono text-text-muted">1.</span> {t("termsPage.s1Title")}
            </h2>
            <p>{t("termsPage.s1Body")}</p>
          </section>

          {/* Section 2 */}
          <section>
            <h2 className="text-base sm:text-lg font-semibold text-text-primary mb-2 flex items-center gap-2">
              <span className="font-mono text-text-muted">2.</span> {t("termsPage.s2Title")}
            </h2>
            <p className="mb-2.5">{t("termsPage.s2Intro")}</p>
            <ul className="list-disc pl-5 space-y-1.5 text-text-secondary">
              <li>
                <strong className="text-text-primary">{t("termsPage.s2FreeLabel")}</strong>{" "}
                {t("termsPage.s2FreeBody")}
              </li>
              <li>
                <strong className="text-text-primary">{t("termsPage.s2ProLabel")}</strong>{" "}
                {t("termsPage.s2ProBody")}
              </li>
            </ul>
          </section>

          {/* Section 3 */}
          <section>
            <h2 className="text-base sm:text-lg font-semibold text-text-primary mb-2 flex items-center gap-2">
              <span className="font-mono text-text-muted">3.</span> {t("termsPage.s3Title")}
            </h2>
            <div className="space-y-3.5">
              <div>
                <h3 className="font-semibold text-text-primary mb-1">{t("termsPage.s3PricingTitle")}</h3>
                <p>{t("termsPage.s3PricingBody")}</p>
              </div>

              <div>
                <h3 className="font-semibold text-text-primary mb-1">{t("termsPage.s3PaymentsTitle")}</h3>
                <p>{t("termsPage.s3PaymentsBody")}</p>
              </div>

              <div>
                <h3 className="font-semibold text-text-primary mb-1">{t("termsPage.s3CancelTitle")}</h3>
                <p>{t("termsPage.s3CancelBody")}</p>
              </div>

              <div>
                <h3 className="font-semibold text-text-primary mb-1">{t("termsPage.s3VouchersTitle")}</h3>
                <p>{t("termsPage.s3VouchersBody")}</p>
              </div>
            </div>
          </section>

          {/* Section 4 */}
          <section>
            <h2 className="text-base sm:text-lg font-semibold text-text-primary mb-2 flex items-center gap-2">
              <span className="font-mono text-text-muted">4.</span> {t("termsPage.s4Title")}
            </h2>
            <div className="space-y-3.5">
              <p>{t("termsPage.s4Intro")}</p>

              <div>
                <h3 className="font-semibold text-text-primary mb-1">{t("termsPage.s4DataTitle")}</h3>
                <p>{t("termsPage.s4DataBody")}</p>
              </div>

              <div>
                <h3 className="font-semibold text-text-primary mb-1">{t("termsPage.s4ErasureTitle")}</h3>
                <p>{t("termsPage.s4ErasureBody")}</p>
              </div>

              <div>
                <h3 className="font-semibold text-text-primary mb-1">{t("termsPage.s4PortabilityTitle")}</h3>
                <p>{t("termsPage.s4PortabilityBody")}</p>
              </div>
            </div>
          </section>

          {/* Section 5 */}
          <section>
            <h2 className="text-base sm:text-lg font-semibold text-text-primary mb-2 flex items-center gap-2">
              <span className="font-mono text-text-muted">5.</span>{" "}
              {t("termsPage.s5Title")}
            </h2>
            <div className="space-y-2.5">
              <p>
                <strong className="text-text-primary">{t("termsPage.s5SoleLabel")}</strong>{" "}
                {t("termsPage.s5SoleBody")}
              </p>
              <p>
                <strong className="text-text-primary">{t("termsPage.s5NoVerifyLabel")}</strong>{" "}
                {t("termsPage.s5NoVerifyBody")}
              </p>
              <p>
                <strong className="text-text-primary">{t("termsPage.s5ReportLabel")}</strong>{" "}
                {t("termsPage.s5ReportBody")}
              </p>
            </div>
          </section>

          {/* Section 6 */}
          <section>
            <h2 className="text-base sm:text-lg font-semibold text-text-primary mb-2 flex items-center gap-2">
              <span className="font-mono text-text-muted">6.</span> {t("termsPage.s6Title")}
            </h2>
            <p className="mb-2">{t("termsPage.s6Body")}</p>
            <div className="bg-surface-container-high p-3.5 rounded-lg border border-outline-variant text-xs font-mono text-text-muted space-y-1">
              <p>Email: <span className="text-text-primary">support@skorbrd.com</span></p>
              <p>Privacy & Data Protection: <span className="text-text-primary">support@skorbrd.com</span></p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
