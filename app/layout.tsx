import type { Metadata } from "next";
import { Manrope, Inter, Space_Grotesk } from "next/font/google";
import { Suspense } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "@/components/AuthProvider";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import TopNavBar from "@/components/TopNavBar";
import BottomTabBar from "@/components/BottomTabBar";
import Footer from "@/components/Footer";
import NonBlockingIconFont from "@/components/NonBlockingIconFont";
import ServiceWorkerRegistrar from "@/components/ServiceWorkerRegistrar";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-headline",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-body",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-label",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://skorbrd.com'),
  title: {
    default: 'ScoreBoard',
    template: '%s | ScoreBoard',
  },
  description: "DON'T JUST FOLLOW. BE PART OF THE GAME.",
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ScoreBoard',
  },
  openGraph: {
    type: 'website',
    siteName: 'ScoreBoard',
    images: [{
      url: '/backgrounds/hero-courtside.webp',
      width: 1200,
      height: 630,
      alt: 'ScoreBoard - Social live scoring platform',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ScoreBoard',
    description: "DON'T JUST FOLLOW. BE PART OF THE GAME.",
    images: ['/backgrounds/hero-courtside.webp'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${manrope.variable} ${inter.variable} ${spaceGrotesk.variable} h-full antialiased dark`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body suppressHydrationWarning className="min-h-full flex flex-col bg-background text-on-background pt-16 sm:pt-20 pb-20 md:pb-0">
        <ServiceWorkerRegistrar />
        <NonBlockingIconFont />
        <LanguageProvider>
          <AuthProvider initialUser={null}>
            <Suspense fallback={<nav className="fixed top-0 w-full h-16 sm:h-20 bg-slate-950/40 backdrop-blur-xl z-50 border-b border-white/5" />}>
              <TopNavBar />
            </Suspense>
            <main className="flex-1 flex flex-col w-full">
              {children}
            </main>
            <Suspense fallback={null}>
              <Footer />
            </Suspense>
            <Suspense fallback={null}>
              <BottomTabBar />
            </Suspense>
            <Toaster
              theme="dark"
              position="bottom-right"
              closeButton
              toastOptions={{
                classNames: {
                  toast:
                    "!bg-surface-container !border !border-outline-variant !text-text-primary !rounded-xl !shadow-2xl !font-sans",
                  title: "!text-xs !font-medium !text-text-primary",
                  description: "!text-xs !text-text-muted",
                  closeButton:
                    "!bg-surface-container-high !border-outline-variant !text-text-muted hover:!text-text-primary",
                  error: "!border-rose-500/30",
                  actionButton:
                    "!bg-text-primary !text-surface-container-lowest !text-xs !font-medium !rounded-lg",
                  cancelButton:
                    "!bg-surface-container-high !text-text-secondary !text-xs !font-medium !rounded-lg",
                },
              }}
            />
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
