"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Bell, ArrowLeftRight, LogOut, Menu, Settings, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useLogout } from "@/modules/auth/hooks/auth.hook";
import { useAuthStore } from "@/shared/auth/store";
import {
  accountSettingsHref,
  accountWorkspaceLinks,
} from "@/shared/helpers/account-navigation";
import { cn } from "@/lib/utils";
import { useMenuText } from "@/shared/hooks/menu-preferences";

export const drawerItem =
  "flex w-full min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-left text-[15px] font-semibold transition-colors [&_svg]:size-5 [&_svg]:shrink-0 hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary";
export const drawerTitle =
  "px-3 pb-1 pt-4 text-[11px] font-bold uppercase tracking-widest text-muted-foreground";

export function MobileDrawer({
  identity,
  children,
  workspace = false,
}: {
  identity: ReactNode;
  children: ReactNode;
  workspace?: boolean;
}) {
  const tr = useTranslate();
  const drawer = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const drawerId = useId();
  const [expanded, setExpanded] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const logout = useLogout();
  const path = usePathname();
  const user = useAuthStore((s) =>
    s.status === "authenticated" ? s.user : null,
  );
  const t = useMenuText();
  useEffect(() => {
    const media = window.matchMedia("(min-width:48rem)");
    function dismiss() {
      if (media.matches) drawer.current?.close();
    }
    media.addEventListener("change", dismiss);
    return () => media.removeEventListener("change", dismiss);
  }, []);
  useEffect(() => {
    drawer.current?.close();
  }, [path, user?.id]);
  if (!user) return null;
  const links = accountWorkspaceLinks(path, user.roles ?? []);
  const account = path.startsWith("/admin")
    ? accountSettingsHref(path, user.roles ?? [])
    : "/account/settings";
  function open() {
    const panel = drawer.current;
    if (!panel || panel.open) return;
    setConfirm(false);
    panel.showModal();
    setExpanded(true);
    panel
      .querySelector<HTMLElement>("[data-close]")
      ?.focus({ preventScroll: true });
    const nav = panel.querySelector("nav");
    if (nav) nav.scrollTop = 0;
    panel
      .querySelector('nav [aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }
  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-label={workspace ? tr("Open workspace menu") : tr("Open account menu")}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-controls={drawerId}
        onClick={open}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl bg-transparent text-primary transition-opacity active:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
      >
        <Menu className="size-7" aria-hidden />
      </button>
      <dialog
        id={drawerId}
        ref={drawer}
        aria-label={workspace ? tr("Workspace menu") : tr("Account menu")}
        onClose={() => {
          setExpanded(false);
          setConfirm(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (
            event.target === event.currentTarget ||
            (event.target instanceof Element &&
              event.target.closest("a,[data-dismiss]"))
          )
            drawer.current?.close();
        }}
        className="workspace-drawer fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-none bg-transparent p-0 text-foreground backdrop:bg-[#071333]/45 md:hidden"
      >
        <div className="flex h-full w-[min(88vw,23rem)] flex-col overflow-y-auto overscroll-contain rounded-r-3xl bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="min-w-0 flex-1">{identity}</div>
            <button
              type="button"
              aria-label={workspace ? tr("Close workspace menu") : tr("Close account menu")}
              data-close
              onClick={() => drawer.current?.close()}
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-muted text-primary hover:bg-accent-soft"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {confirm ? (
            <div
              className="my-auto grid gap-3 px-5 py-6"
              role="group"
              aria-label={t("Sign out?")}
            >
              <p className="text-xl font-bold" aria-live="polite">
                {t("Sign out?")}
              </p>
              <p className="text-sm text-muted-foreground">
                {t("You can still browse cars and agencies.")}
              </p>
              <button
                type="button"
                className="min-h-12 cursor-pointer rounded-xl bg-destructive font-semibold text-white"
                disabled={leaving}
                onClick={async () => {
                  setLeaving(true);
                  try {
                    await logout();
                  } finally {
                    setLeaving(false);
                  }
                }}
              >
                {t("Sign Out")}
              </button>
              <button
                type="button"
                className="min-h-12 cursor-pointer rounded-xl bg-muted font-semibold text-primary"
                disabled={leaving}
                onClick={() => setConfirm(false)}
              >
                {t("Cancel")}
              </button>
            </div>
          ) : (
            <>
              <nav
                aria-label={workspace ? tr("Workspace") : tr("Account links")}
                className="min-h-20 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 [@media(max-height:490px)]:flex-none [@media(max-height:490px)]:overflow-visible"
              >
                {children}
              </nav>
              <div className="shrink-0 space-y-0.5 border-t border-border px-3 py-2">
                {links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(drawerItem, "text-foreground")}
                  >
                    <ArrowLeftRight aria-hidden />
                    {t(link.label)}
                  </Link>
                ))}
                <Link
                  href={account}
                  className={cn(
                    drawerItem,
                    path === account
                      ? "bg-primary text-primary-foreground hover:bg-primary"
                      : "text-foreground",
                  )}
                  aria-current={path === account ? "page" : undefined}
                >
                  <Settings aria-hidden />
                  {t("Personal settings")}
                </Link>
                <div className="mt-1 border-t border-border pt-1">
                  <button
                    type="button"
                    className={cn(
                      drawerItem,
                      "min-h-12 cursor-pointer text-destructive hover:bg-destructive/5",
                    )}
                    onClick={() => setConfirm(true)}
                  >
                    <LogOut aria-hidden />
                    {t("Sign Out")}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

export function NotificationMenuButton() {
  const t = useMenuText();
  return (
    <button
      className={cn(drawerItem, "cursor-pointer [&_svg]:text-primary")}
      data-dismiss
      type="button"
      onClick={() => {
        // Return focus to the bell only once the modal releases its focus trap.
        requestAnimationFrame(() => {
          const bell = document.getElementById("header-notifications");
          if (bell?.getAttribute("aria-expanded") === "false") bell.click();
          bell?.focus();
        });
      }}
    >
      <Bell aria-hidden />
      {t("Notifications")}
    </button>
  );
}
