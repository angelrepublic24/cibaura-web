"use client";

import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { AgencySettingsNav } from "@/modules/agency/components/agency-settings-nav";
import { PermissionGate } from "@/modules/agency/components/permission-gate";
import { StripePayoutsCard } from "@/modules/agency/components/stripe-payouts-card";
import { LoadingState } from "@/shared/components/states";

export default function AgencyWalletSettingsPage() {
  return <PermissionGate permission="wallet:view"><div className="w-full space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Settings</p><h1 className="font-display text-3xl">Wallet</h1><p className="mt-2 text-sm text-muted-foreground">Manage the account where you receive your earnings.</p></div><Link href="/agency/earnings" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">View earnings<ArrowUpRight className="h-4 w-4" /></Link></header>
    <AgencySettingsNav />
    <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
      <Suspense fallback={<LoadingState label="Loading payout account…" />}><StripePayoutsCard /></Suspense>
      <aside className="self-start rounded-2xl border border-border bg-surface p-6"><ShieldCheck className="mb-4 h-6 w-6 text-primary" /><h2 className="font-semibold">Your payout destination</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Add your bank details here. Cibaura sends them securely to Stripe for verification and keeps only the bank name and final digits.</p><p className="mt-4 text-sm leading-6 text-muted-foreground">Your rental income and withdrawals are in Earnings. Updating an account here does not start a withdrawal.</p></aside>
    </div>
  </div></PermissionGate>;
}
