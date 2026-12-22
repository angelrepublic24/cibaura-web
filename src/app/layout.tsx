import { DisplayPreferences } from "@/shared/hooks/menu-preferences";
import { Localized } from "@/shared/i18n/localized";
import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import QueryProvider from "@/shared/providers/query-provider";
import { SiteHeader } from "@/shared/components/site-header";
import { MarketplaceOnly } from "@/shared/components/marketplace-chrome";
import { SiteFooterNav } from "@/shared/components/site-footer-nav";
import { Logo } from "@/shared/components/logo";
import { SUPPORT_PATH } from "@/shared/config/support";
import { OG_IMAGE, SITE_URL } from "@/shared/seo/metadata";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  title: {
    default: "Cibaura — rent a car near you",
    template: "%s · Cibaura",
  },
  description:
    "Multi-vendor rent-a-car marketplace: search by city and dates, compare local agencies, book in minutes.",
  openGraph: {
    title: "Cibaura — mobility, reservations, rental marketplace",
    description:
      "Search by city and dates, compare local agencies, book in minutes.",
    siteName: "Cibaura",
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: "Cibaura" }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Cibaura — mobility, reservations, rental marketplace",
    description:
      "Search by city and dates, compare local agencies, book in minutes.",
    images: [OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <DisplayPreferences>
        <QueryProvider>
          <SiteHeader />
          <main className="min-h-[calc(100vh-var(--header-h))]">{children}</main>
          {/* Not inside a console: there the shell already fills the screen,
              and hanging this underneath gave every admin and agency page a
              second scrollbar. See `MarketplaceOnly`. */}
          <MarketplaceOnly>
          <footer className="mt-20 bg-navy text-navy-foreground">
            <div className="marketplace-shell py-12">
              <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
                <div className="max-w-sm space-y-3">
                  <Logo onDark />
                  <p className="text-xs leading-relaxed text-cream/70">
                    <Localized text="Find a car for your next trip or list your own." />
                  </p>
                </div>
                <div className="flex flex-col gap-8 sm:flex-row sm:gap-16">
                  <SiteFooterNav />
                  {/*
                    Support leads this column, above the legal pages: it is
                    the one link here somebody follows because they have a
                    problem right now, and it is the URL the app stores point
                    their mandatory Support field at — so the site has to
                    carry it somewhere a person can find without being told.
                  */}
                  <nav className="flex flex-col gap-2 text-sm text-cream/80">
                    <span className="text-xs font-semibold uppercase tracking-wide text-cream/50">
                      <Localized text="Help & legal" />
                    </span>
                    <Link href={SUPPORT_PATH} className="hover:text-cream">
                      <Localized text="Support" />
                    </Link>
                    <Link href="/legal/terms" className="hover:text-cream">
                      <Localized text="Terms of Service" />
                    </Link>
                    <Link href="/legal/privacy" className="hover:text-cream">
                      <Localized text="Privacy Policy" />
                    </Link>
                  </nav>
                </div>
              </div>
              <div className="mt-10 flex flex-col items-center gap-2 border-t border-cream/10 pt-6 text-xs text-cream/60 sm:flex-row sm:justify-between">
                <span>
                  © {new Date().getFullYear()} Cibaura. <Localized text="All rights reserved." />
                </span>
                <span>
                  <Localized text="Built by" />{" "}
                  <a
                    href="https://drts.us"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-cream underline-offset-2 hover:underline"
                  >
                    drts.us
                  </a>
                </span>
              </div>
            </div>
          </footer>
          </MarketplaceOnly>
        </QueryProvider>
        </DisplayPreferences>
      </body>
    </html>
  );
}
