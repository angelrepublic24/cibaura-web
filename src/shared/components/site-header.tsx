"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { LanguageSwitch } from "@/shared/i18n/language-switch";
import { useEffect, useRef } from "react";
import { Building2, CarFront, ChevronDown, LogIn, Menu } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  AGENCY_SIGNUP_PATH,
  HOST_SIGNUP_LABEL,
  HOST_SIGNUP_PATH,
} from "@/shared/config/supply";
import { useMe } from "@/modules/auth/hooks/auth.hook";
import { useAuthStore } from "@/shared/auth/store";
import { CustomerMenu } from "@/shared/components/customer-menu";
import { UserMenu } from "@/shared/components/user-menu";
import { NotificationBell } from "@/modules/notifications/components/notification-bell";
import { Logo } from "@/shared/components/logo";
import { cn } from "@/lib/utils";

/** Public search is the same for everyone. Personal navigation requires a session. */
export function SiteHeader() {
  const tr = useTranslate();
  useMe(); // hydrate session on every page
  const pathname = usePathname();
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (
        menu.current?.open &&
        event.target instanceof Node &&
        !menu.current.contains(event.target)
      ) {
        menu.current.open = false;
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);
  const isMember = useAuthStore((s) =>
    s.hasRole("agency_owner", "agency_staff"),
  );

  // After every hook, never before — bailing earlier would change the hook
  // order between routes. Matched exactly so a future `/authors` keeps its
  // header.
  if (pathname === "/auth" || pathname.startsWith("/auth/")) return null;

  // The console is an app shell that fills the viewport, so a header capped at
  // the storefront's reading width would float in the middle of it with the
  // content running underneath to both edges. Same header, same height — it
  // just stops being centred where the page behind it is not.
  const inConsole = pathname === "/admin" || pathname.startsWith("/admin/");

  const marketplace =
    !inConsole && pathname !== "/agency" && !pathname.startsWith("/agency/");
  const signedIn = status === "authenticated" && !!user;
  const showSignup =
    !isMember &&
    !inConsole &&
    pathname !== "/agency" &&
    !pathname.startsWith("/agency/");
  const next =
    pathname === HOST_SIGNUP_PATH || pathname === AGENCY_SIGNUP_PATH
      ? `?next=${pathname}`
      : /^\/(cars|agencies)(\/|$)/.test(pathname)
        ? `?next=${encodeURIComponent(pathname)}`
        : "";

  const linkCls =
    "rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
        <div
          className={cn(
            "flex h-16 items-center justify-between gap-1 sm:gap-4",
            inConsole ? "w-full px-6" : "marketplace-shell",
          )}
        >
          {/*
          IN THE CONSOLE THE LOGO IS THE CONSOLE'S HOME. Everywhere else it
          goes to the storefront, which is what stops an agency owner — who is
          also a customer — from being trapped in their workspace. But the
          console is a shell with its own chrome, and dropping an admin into
          the customer marketplace from it reads as being thrown out. The way
          back to the storefront is the account menu's "Switch to customer".
        */}
          {!marketplace && signedIn && (
            <div
              id="workspace-menu-slot"
              className="mr-1 empty:hidden md:hidden"
            />
          )}
          <Link
            href={inConsole ? "/admin" : "/"}
            aria-label={inConsole ? tr("Cibaura — console") : tr("Cibaura — home")}
            className={cn(
              "flex min-w-0 items-center",
              "max-lg:mr-auto",
              !marketplace && "mr-auto",
            )}
          >
            <Logo
              priority
              className="h-8 w-auto max-w-full object-contain md:h-9"
            />
          </Link>

          {marketplace && (
            <nav
              aria-label={tr("Explore")}
              className="mr-auto ml-4 hidden items-center gap-1 lg:flex"
            >
              <Link
                href="/"
                className={cn(
                  linkCls,
                  pathname === "/" &&
                    "text-primary underline decoration-sky-400 decoration-2 underline-offset-8",
                )}
              >
                {tr("Home")}
              </Link>
              <Link
                href="/agencies"
                className={cn(
                  linkCls,
                  pathname.startsWith("/agencies") &&
                    "text-primary underline decoration-sky-400 decoration-2 underline-offset-8",
                )}
              >
                {tr("Agencies")}
              </Link>
              <Link href="/#how-it-works" className={linkCls}>
                {tr("How it works")}
              </Link>
            </nav>
          )}
          <nav aria-label={tr("Account")} className="flex min-w-0 items-center gap-1">
            {marketplace && (
              <details
                key={pathname}
                ref={menu}
                className={cn(
                  "group relative hidden md:block",
                  !showSignup && "lg:hidden",
                )}
                onBlur={(e) => {
                  if (
                    e.relatedTarget &&
                    !e.currentTarget.contains(e.relatedTarget)
                  )
                    e.currentTarget.open = false;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.currentTarget.open = false;
                    e.currentTarget.querySelector("summary")?.focus();
                  }
                }}
              >
                <summary className="flex min-h-10 cursor-pointer list-none items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold text-primary hover:bg-muted sm:gap-2 sm:px-3 sm:text-sm [&::-webkit-details-marker]:hidden">
                  {showSignup ? (
                    <>
                      <CarFront size={18} className="hidden md:block" />
                      {tr("List your car")}
                      <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                    </>
                  ) : (
                    <Menu size={20} aria-label={tr("Menu")} />
                  )}
                </summary>
                <div
                  className="absolute right-0 top-full mt-2 w-52 rounded-2xl border border-border bg-surface p-2 shadow-xl max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:w-auto"
                  onClick={(e) => {
                    if ((e.target as Element).closest("a"))
                      e.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                  }}
                >
                  {showSignup && (
                    <>
                      <Link
                        href={HOST_SIGNUP_PATH}
                        className={cn(linkCls, "block text-primary")}
                      >
                        {tr(HOST_SIGNUP_LABEL)}
                      </Link>
                      <Link
                        href={AGENCY_SIGNUP_PATH}
                        className={cn(linkCls, "block text-primary")}
                      >
                        {tr("Register an agency")}
                      </Link>
                    </>
                  )}
                  <div className="lg:hidden">
                    <Link href="/agencies" className={cn(linkCls, "block")}>
                      {tr("Agencies")}
                    </Link>
                    <Link
                      href="/#how-it-works"
                      className={cn(linkCls, "block")}
                    >
                      {tr("How it works")}
                    </Link>
                  </div>
                </div>
              </details>
            )}
            {signedIn ? (
              <div className="flex items-center gap-2">
                <NotificationBell />
                <div
                  className={
                    marketplace ? "hidden md:block" : "site-account-avatar"
                  }
                >
                  <UserMenu />
                </div>
              </div>
            ) : (
              <>
                <LanguageSwitch />
                <Link
                  href={`/auth/login${next}`}
                  className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-2xl px-2 text-sm font-semibold text-primary hover:bg-muted sm:px-3"
                  onClick={(event) => {
                    if (
                      /^\/(cars|agencies)(\/|$)/.test(pathname) &&
                      window.location.search
                    ) {
                      // Preserve public filters when returning from the login form.
                      if (
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey
                      )
                        return;
                      event.preventDefault();
                      router.push(
                        "/auth/login?next=" +
                          encodeURIComponent(pathname + window.location.search),
                      );
                    }
                  }}
                >
                  <LogIn className="hidden size-5 md:block" aria-hidden />{" "}{tr("Sign In")}
                </Link>
                <Link
                  href={`/auth/register${next}`}
                  className="ml-1 hidden md:inline-flex h-10 items-center whitespace-nowrap rounded-full bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover max-[360px]:px-2 max-[360px]:text-xs sm:px-4"
                >
                  {tr("Sign up")}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      {marketplace && signedIn ? <CustomerMenu /> : null}
      {(pathname === "/" || pathname === "/agencies") && (
        <nav
          className="marketplace-shell mt-3 grid grid-cols-2 rounded-2xl bg-muted p-1 lg:hidden"
          aria-label={tr("Browse")}
        >
          {[
            { href: "/", text: tr("Cars"), icon: CarFront },
            { href: "/agencies", text: tr("Agencies"), icon: Building2 },
          ].map(({ href, text, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold",
                pathname === href
                  ? "bg-primary text-primary-foreground [&_svg]:text-neon"
                  : "text-muted-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {text}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
