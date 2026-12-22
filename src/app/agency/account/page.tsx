"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Settings,
  Users,
  Wallet,
  ShieldCheck,
} from "lucide-react";
import {
  useAgencyBranches,
  useAgencySession,
} from "@/modules/agency/hooks/agency.hook";
import {
  assignedBranches,
  roleNames,
} from "@/modules/agency/helpers/workspace";
import { PERMISSION_LABELS } from "@/modules/agency/helpers/agency.helper";
import { ErrorState, LoadingState } from "@/shared/components/states";

export default function WorkspaceAccount() {
  const tr = useTranslate();
  const session = useAgencySession();
  const branches = useAgencyBranches(!!session.data);
  if (session.isError)
    return (
      <ErrorState
        title={tr("Could not load your account")}
        onRetry={() => session.refetch()}
      />
    );
  if (!session.data) return <LoadingState label={tr("Loading account…")} />;
  const { agency, membership } = session.data;
  const can = (p: (typeof membership.permissions)[number]) =>
    membership.permissions.includes(p);
  const links = [
    {
      label: tr("Team permissions"),
      icon: Users,
      href: "/agency/staff",
      show: can("staff:manage") && agency.kind !== "individual",
    },
    {
      label: tr("Earnings & payouts"),
      icon: Wallet,
      href: "/agency/wallet",
      show: can("wallet:view"),
    },
    {
      label: tr("Manage branches"),
      icon: Building2,
      href: "/agency/branches",
      show: can("branches:manage"),
    },
    {
      label: tr("Settings"),
      icon: Settings,
      href: "/agency/settings",
      show: can("agency:settings"),
    },
  ];
  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">
        {agency.kind === "individual" ? tr("Host account") : tr("Agency account")}
      </h1>
      <section className="agency-blue flex flex-wrap items-center justify-between gap-3 p-6">
        <div className="min-w-0">
          <h2 className="break-words text-2xl font-bold">{agency.name}</h2>
          <p className="mt-2 text-sm text-blue-100">
            {tr(agency.kind === "individual" && membership.role === "owner" ? "Private host" : roleNames[membership.role])} ·{" "}
            {assignedBranches(membership.branchScope, branches.data ?? [], tr)}
          </p>
        </div>
        {agency.verificationStatus === "verified" && (
          <span className="flex items-center gap-2 text-sm">
            <ShieldCheck className="size-5 text-cyan-300" />{" "}{tr("Verified")}
          </span>
        )}
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-lg font-bold">{tr("Your permissions")}</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {membership.permissions.map((p) => (
              <li key={p} className="flex items-center gap-2 py-2.5">
                <ShieldCheck className="size-4 text-primary" />
                {tr(PERMISSION_LABELS[p])}
              </li>
            ))}
          </ul>
          {!membership.permissions.length && (
            <p className="text-sm text-muted-foreground">
              {tr("You have no assigned permissions yet.")}
            </p>
          )}
        </section>
        <div className="space-y-3">
          {links
            .filter((l) => l.show)
            .map(({ label, icon: Icon, href }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-5 text-sm font-semibold hover:border-primary/40"
              >
                <Icon className="size-5 text-primary" />
                {label}
                <ArrowRight className="ml-auto size-4" />
              </Link>
            ))}
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-2xl bg-muted p-4 text-sm font-semibold text-primary hover:bg-accent-soft"
          >
            {tr("Switch to customer")}{" "}<ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
