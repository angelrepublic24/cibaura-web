"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePermission } from "@/modules/agency/hooks/agency.hook";
import { cn } from "@/lib/utils";

export function AgencySettingsNav() {
  const pathname = usePathname();
  const { can } = usePermission();
  const links = [
    ...(can("agency:settings") ? [{ href: "/agency/settings", label: "General" }] : []),
    ...(can("wallet:view") ? [{ href: "/agency/settings/wallet", label: "Wallet" }] : []),
  ];
  return <nav aria-label="Agency settings" className="flex gap-6 border-b border-border">{links.map(link => <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined} className={cn("border-b-2 px-1 py-3 text-sm font-medium", pathname === link.href ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{link.label}</Link>)}</nav>;
}
