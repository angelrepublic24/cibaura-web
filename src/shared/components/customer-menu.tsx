"use client";
import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, MessageCircle, Compass, UserRound } from "lucide-react";
import { useMenuText } from "@/shared/hooks/menu-preferences";
import { cn } from "@/lib/utils";

const destinations = [
  { label: "Explore", icon: Compass, href: "/" },
  { label: "Bookings", icon: CalendarDays, href: "/account" },
  { label: "Messages", icon: MessageCircle, href: "/account/messages" },
  { label: "Account", icon: UserRound, href: "/account/menu" },
] as const;

// Only mounted by the signed-in storefront. The workspace owns its own navigation.
export function CustomerMenu() {
  const tr = useTranslate();
  const path = usePathname();
  const t = useMenuText();
  const active = path.startsWith("/account/messages")
    ? "Messages"
    : path === "/account" || path.startsWith("/account/bookings/")
      ? "Bookings"
      : path.startsWith("/account/")
        ? "Account"
        : "Explore";
  return (
    <nav
      aria-label={tr("Customer")}
      className="customer-tabs fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-white px-1 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] md:hidden"
    >
      {destinations.map(({ href, label, icon: Icon }) => (
        <Link
          href={href}
          key={href}
          aria-current={label === active ? "page" : undefined}
          className={cn(
            "grid min-h-[3.8rem] min-w-0 content-center justify-items-center gap-1 rounded-xl text-[11px] leading-tight focus-visible:outline-2 focus-visible:outline-primary",
            active === label
              ? "font-bold text-primary"
              : "font-medium text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "grid h-7 w-11 place-items-center rounded-full",
              active === label && "bg-blue-50",
            )}
          >
            <Icon aria-hidden size={21} />
          </span>
          {t(label)}
        </Link>
      ))}
    </nav>
  );
}
