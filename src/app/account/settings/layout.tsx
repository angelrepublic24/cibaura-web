"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  ArrowLeft,
  CreditCard,
  IdCard,
  Globe,
  LockKeyhole,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { useAuthStore } from "@/shared/auth/store";
import { accountInitials } from "@/shared/helpers/account-navigation";
import "./settings.css";

const ITEMS = [
  { href: "/account/settings/profile", label: "Profile", icon: UserRound },
  { href: "/account/settings/documents", label: "Documents", icon: IdCard },
  {
    href: "/account/settings/payment-methods",
    label: "Payment methods",
    icon: CreditCard,
  },
  {
    href: "/account/settings/preferences",
    label: "Language & currency",
    icon: Globe,
  },
  { href: "/account/settings/security", label: "Security", icon: LockKeyhole },
  {
    href: "/account/settings/privacy",
    label: "Privacy & account",
    icon: SlidersHorizontal,
  },
];

/** Only Settings gets a sidebar; phones retain all destinations in a compact grid. */
export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tr = useTranslate();
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const current =
    ITEMS.find((item) => item.href === pathname) ??
    ITEMS.find(
      (item) =>
        item.href.endsWith("/privacy") &&
        [
          "/account/settings/blocked",
          "/account/settings/delete-account",
        ].includes(pathname),
    ) ??
    ITEMS[0];
  return (
    <div className="settings-studio">
      <aside className="settings-rail">
        <div className="settings-rail-title">
          <span className="settings-eyebrow">{tr("Your account")}</span>
          <h1>{tr("Settings")}</h1>
        </div>
        <nav aria-label={tr("Settings")} className="settings-nav">
          {ITEMS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={current?.href === href ? "page" : undefined}
            >
              <Icon aria-hidden="true" />
              {tr(label)}
            </Link>
          ))}
        </nav>
        <div className="settings-rail-account">
          <span className="settings-avatar" aria-hidden="true">
            {accountInitials(user?.fullName, user?.email)}
          </span>
          <div>
            <strong>{user?.fullName}</strong>
            <small>{tr("Personal account")}</small>
          </div>
        </div>
      </aside>
      <div className="settings-main">
        <div className="settings-breadcrumb">
          {pathname === "/account/settings" ? (
            <Link
              href="/account/menu"
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary"
            >
              <ArrowLeft size={18} />
              {tr("Account")}
            </Link>
          ) : (
            <>
              <Link
                href="/account/settings"
                className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary"
              >
                <ArrowLeft size={18} className="md:hidden" />
                {tr("Settings")}
              </Link>
              <ChevronRight aria-hidden="true" />
              <span>{tr(current?.label)}</span>
            </>
          )}
        </div>
        <section className="min-w-0">{children}</section>
      </div>
    </div>
  );
}
