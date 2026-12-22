"use client";

import Link from "next/link";
import {
  ChevronRight,
  CreditCard,
  Globe,
  IdCard,
  LockKeyhole,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useMenuText } from "@/shared/hooks/menu-preferences";
import { NotificationMenuButton } from "@/shared/components/mobile-drawer";

export function SettingsOverview() {
  const t = useMenuText();
  const section = (path: string, label: string, Icon: LucideIcon) => (
    <Link
      href={"/account/settings/" + path}
      className="flex min-h-16 items-center gap-3 rounded-xl px-3 py-3 font-semibold hover:bg-muted"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-primary">
        <Icon size={21} aria-hidden />
      </span>
      <span className="flex-1 text-[15px]">{t(label)}</span>
      <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
    </Link>
  );
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">{t("Settings")}</h1>
      <div className="divide-y divide-border rounded-3xl border border-border bg-surface px-2">
        {section("profile", "Personal details", UserRound)}
        {section("documents", "License & documents", IdCard)}
        {section("payment-methods", "Payment methods", CreditCard)}
        {section("security", "Security", LockKeyhole)}
        {section("privacy", "Privacy & account", ShieldCheck)}
      </div>
      <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        {t("Preferences")}
      </h2>
      <div className="divide-y divide-border rounded-3xl border border-border bg-surface px-2">
        <NotificationMenuButton />
        {section("preferences", "Language & currency", Globe)}
      </div>
    </div>
  );
}
