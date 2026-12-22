"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Building2,
  CarFront,
  ChevronRight,
  Heart,
  HelpCircle,
  LogOut,
  Settings,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { useAuthStore } from "@/shared/auth/store";
import { useLogout } from "@/modules/auth/hooks/auth.hook";
import {
  accountInitials,
  accountWorkspaceLinks,
} from "@/shared/helpers/account-navigation";
import { AGENCY_SIGNUP_PATH, HOST_SIGNUP_PATH } from "@/shared/config/supply";
import { SUPPORT_PATH } from "@/shared/config/support";
import { useMenuText } from "@/shared/hooks/menu-preferences";
import {
  NotificationMenuButton,
  drawerItem,
} from "@/shared/components/mobile-drawer";
import { cn } from "@/lib/utils";

const card =
  "divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-surface p-1";
export default function AccountPage() {
  const t = useMenuText();
  const path = usePathname();
  const logout = useLogout();
  const confirm = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const user = useAuthStore((s) =>
    s.status === "authenticated" ? s.user : null,
  );
  if (!user) return null;
  const links = accountWorkspaceLinks(path, user.roles);
  const link = (
    href: string,
    label: string,
    Icon: LucideIcon,
    hint?: string,
  ) => (
    <Link
      key={href}
      href={href}
      className={cn(drawerItem, "min-h-14 gap-3 [&_svg]:text-primary")}
    >
      <Icon aria-hidden />
      <span className="flex-1">
        {t(label)}
        {hint && (
          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
            {t(hint)}
          </span>
        )}
      </span>
      <ChevronRight className="opacity-55" aria-hidden />
    </Link>
  );
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">{t("Account")}</h1>
      <Link
        href="/account/settings/profile"
        className="flex items-center gap-3 rounded-3xl bg-primary px-4 py-5 text-white"
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-xl font-bold text-neon">
          {accountInitials(user.fullName, user.email)}
        </span>
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-lg">
            {user.fullName || user.email}
          </strong>
          <span className="block truncate text-xs text-white/90">
            {user.email}
          </span>
          <span className="mt-1 block text-sm font-semibold text-neon">
            {t("View and edit profile")}
          </span>
        </span>
        <ChevronRight size={19} aria-hidden />
      </Link>
      <section aria-label={t("My account")} className={card}>
        {link(
          "/account/settings",
          "Settings",
          Settings,
          "Documents, payments, security and language",
        )}
        <NotificationMenuButton />
        {link("/account/favorites", "Favorites", Heart)}
      </section>
      {!links.length ? (
        <section aria-label={t("Start hosting")} className={card}>
          {link(HOST_SIGNUP_PATH, "List my car", CarFront)}
          {link(AGENCY_SIGNUP_PATH, "Register an agency", Building2)}
        </section>
      ) : (
        <div className={card}>
          {links.map((l) => link(l.href, l.label, ArrowLeftRight))}
          {user.roles.includes("platform_admin") &&
            link("/admin/settings", "Platform settings", SlidersHorizontal)}
        </div>
      )}
      <div className={card}>
        {link(SUPPORT_PATH, "Help & support", HelpCircle)}
      </div>
      <button
        type="button"
        className={cn(
          drawerItem,
          "min-h-14 cursor-pointer border border-border text-destructive",
        )}
        onClick={() => confirm.current?.showModal()}
      >
        <LogOut aria-hidden />
        {t("Sign Out")}
      </button>
      <dialog
        ref={confirm}
        aria-label={t("Sign out?")}
        className="fixed inset-0 m-auto w-[min(90vw,24rem)] rounded-3xl bg-surface p-6 text-foreground shadow-2xl backdrop:bg-[#071333]/45"
      >
        <h2 className="text-xl font-bold">{t("Sign out?")}</h2>
        <p className="my-3 text-sm text-muted-foreground">
          {t("You can still browse cars and agencies.")}
        </p>
        <button
          className="min-h-12 w-full cursor-pointer rounded-2xl bg-destructive font-semibold text-white"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await logout();
            } finally {
              setBusy(false);
            }
          }}
        >
          {t("Sign Out")}
        </button>
        <button
          className="mt-2 min-h-12 w-full cursor-pointer rounded-2xl bg-muted font-semibold text-primary"
          disabled={busy}
          onClick={() => confirm.current?.close()}
        >
          {t("Cancel")}
        </button>
      </dialog>
    </div>
  );
}
