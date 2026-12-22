"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { useAuthStore } from "@/shared/auth/store";
import {
  AGENCY_SIGNUP_PATH,
  HOST_SIGNUP_LABEL,
  HOST_SIGNUP_PATH,
} from "@/shared/config/supply";

/** Keep the footer independent of inventory. City selection belongs in search. */
export function SiteFooterNav() {
  const tr = useTranslate();
  const status = useAuthStore((s) => s.status);
  const hasRole = useAuthStore((s) => s.hasRole);
  const isAgency = hasRole("agency_owner", "agency_staff");
  const isAuthenticated = status === "authenticated";

  return (
    <nav className="flex flex-col gap-2 text-sm text-cream/80">
      <span className="text-xs font-semibold uppercase tracking-wide text-cream/50">
        {tr("Explore")}
      </span>
      <Link href="/cars/all" className="hover:text-cream">
        {tr("Browse cars")}
      </Link>
      <Link href="/agencies" className="hover:text-cream">
        {tr("Agencies")}
      </Link>
      {!isAgency ? (
        <>
          <Link href={HOST_SIGNUP_PATH} className="hover:text-cream">
            {tr(HOST_SIGNUP_LABEL)}
          </Link>
          <Link href={AGENCY_SIGNUP_PATH} className="hover:text-cream">
            {tr("Become an agency")}
          </Link>
        </>
      ) : null}
      {!isAuthenticated ? (
        <Link href="/auth/login" className="hover:text-cream">
          {tr("Log in")}
        </Link>
      ) : null}
    </nav>
  );
}
