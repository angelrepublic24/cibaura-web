"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { CreditCard, ExternalLink, RefreshCw } from "lucide-react";
import {
  usePayoutAccount,
  useSyncPayoutAccount,
} from "@/modules/agency/hooks/agency.hook";
import { usePermission } from "@/modules/agency/hooks/agency.hook";
import { getErrorMessage } from "@/shared/api/errors";
import { BankAccountForm } from "./bank-account-form";
import type { PayoutAccountDto } from "@/shared/types/domain";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { PayoutAccountStatusBadge } from "@/shared/components/wallet-labels";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
/** `?stripe=` values Stripe sends the host back with (spec §4/B11). */
type StripeReturn = "return" | "refresh";

function parseStripeReturn(value: string | null): StripeReturn | null {
  return value === "return" || value === "refresh" ? value : null;
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** `bank_accounts.local.status` → "bank accounts local status" (Stripe requirement keys). */
function humanizeRequirement(key: string): string {
  return key.replace(/[._]/g, " ");
}

const STATUS_COPY: Record<string, string> = {
  not_started:
    "Connect your Dominican bank account, then withdraw available funds whenever you choose. No admin approval is needed.",
  onboarding:
    "Complete your bank details here. Withdrawals become available after the provider verifies your account.",
  restricted:
    "Stripe paused payouts to this account until the information below is provided.",
  active:
    "Your bank account is verified. Withdraw available funds from Earnings and track the transfer until delivery is confirmed.",
  disabled:
    "Payouts to this account were disabled by the platform. Contact support to sort it out.",
};

const ACTION_LABEL: Record<string, string> = {
  not_started: "Add bank account",
  onboarding: "Complete bank details",
  restricted: "Update details",
  active: "Update bank details",
};

/**
 * Wallet bank status and the owner-only inline bank form (ADR-0016).
 * Legacy hosted-onboarding return URLs still trigger a sync for older clients.
 *
 * Reads `useSearchParams` — mount inside a `<Suspense>` boundary.
 */
export function StripePayoutsCard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { can, role } = usePermission();
  const stripeReturn = parseStripeReturn(searchParams.get("stripe"));
  const [appReturn] = useState(
    !!stripeReturn && searchParams.get("platform") === "app",
  );

  const accountQuery = usePayoutAccount();
  const sync = useSyncPayoutAccount();
  const [editing, setEditing] = useState(false);

  // Handle the Stripe round-trip exactly once per page load: both outcomes
  // re-read the recipient (a `refresh` may still carry partial progress).
  const [notice, setNotice] = useState<StripeReturn | null>(null);
  const handledReturn = useRef(false);
  const { mutate: runSync } = sync;
  useEffect(() => {
    if (!stripeReturn || handledReturn.current) return;
    handledReturn.current = true;
    setNotice(stripeReturn);
    runSync();
    router.replace(pathname);
  }, [stripeReturn, runSync, router, pathname]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="h-4 w-4 text-primary" />
            Bank account
          </CardTitle>
          {accountQuery.isSuccess ? (
            <PayoutAccountStatusBadge status={accountQuery.data.status} />
          ) : null}
        </div>
        <CardDescription>
          Bank transfers handled by Stripe. Paid in Dominican pesos at
          Stripe&apos;s exchange rate.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {appReturn ? (
          <a
            href="cibaura://agency/settings/wallet"
            className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-primary"
          >
            Return to the Cibaura app
            <ExternalLink className="h-4 w-4" />
          </a>
        ) : null}
        {notice === "return" ? (
          <p
            className="rounded-[var(--radius-sm)] border border-border bg-muted/60 p-3 text-sm text-muted-foreground"
            role="status"
          >
            {sync.isPending
              ? "Welcome back — checking your Stripe setup…"
              : sync.isError
                ? 'We could not refresh your Stripe status automatically. Use "Refresh status" below.'
                : "Stripe setup updated."}
          </p>
        ) : notice === "refresh" ? (
          <p
            className="rounded-[var(--radius-sm)] border border-warning/30 bg-warning-soft p-3 text-sm text-warning"
            role="status"
          >
            {sync.isPending
              ? "Your Stripe setup link expired — checking what was saved…"
              : "Your Stripe setup link expired or was interrupted. Start it again from the button below — nothing was lost."}
          </p>
        ) : null}

        {accountQuery.isPending ? (
          <LoadingState
            label="Loading Stripe payout status…"
            className="py-4"
          />
        ) : accountQuery.isError ? (
          <ErrorState
            title="Could not load your Stripe payout status"
            message={getErrorMessage(accountQuery.error, "Please try again.")}
            onRetry={() => accountQuery.refetch()}
            className="py-6"
          />
        ) : (
          <AccountBody
            account={accountQuery.data}
            canSetUp={role === "owner" && can("wallet:withdraw")}
            isOwner={role === "owner"}
            onSetUp={() => setEditing(true)}
            settingUp={false}
            linkError={null}
            onSync={() => sync.mutate()}
            syncing={sync.isPending}
            syncError={
              sync.isError && notice === null
                ? getErrorMessage(sync.error, "Could not refresh the status.")
                : null
            }
          />
        )}
        {editing &&
        role === "owner" &&
        can("wallet:withdraw") &&
        accountQuery.data?.onboardingAvailable ? (
          <BankAccountForm onClose={() => setEditing(false)} />
        ) : null}
      </CardContent>
    </Card>
  );
}

function AccountBody({
  account,
  canSetUp,
  isOwner,
  onSetUp,
  settingUp,
  linkError,
  onSync,
  syncing,
  syncError,
}: {
  account: PayoutAccountDto;
  canSetUp: boolean;
  isOwner: boolean;
  onSetUp: () => void;
  settingUp: boolean;
  linkError: string | null;
  onSync: () => void;
  syncing: boolean;
  syncError: string | null;
}) {
  const actionLabel = ACTION_LABEL[account.status];
  const showAction = account.onboardingAvailable && !!actionLabel;
  const method = account.payoutMethod;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {STATUS_COPY[account.status] ?? "Stripe reported an unknown status."}
      </p>

      {method ? (
        <div className="rounded-[var(--radius-sm)] border border-border bg-muted/40 p-3 text-sm">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Bank account on file
          </p>
          <p className="mt-0.5 font-medium text-foreground">
            {method.bankName ?? "Bank account"}
            {method.last4 ? ` •••• ${method.last4}` : ""}
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
              {method.currency}
            </span>
          </p>
        </div>
      ) : null}

      {account.requirementsDue.length > 0 ? (
        <div className="rounded-[var(--radius-sm)] border border-warning/30 bg-warning-soft p-3 text-sm">
          <p className="font-medium text-warning">Stripe still needs</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {account.requirementsDue.map((key) => (
              <li
                key={key}
                className="rounded-full border border-warning/30 bg-surface px-2 py-0.5 text-xs text-foreground"
              >
                {humanizeRequirement(key)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!account.onboardingAvailable ? (
        <p className="text-xs text-muted-foreground">
          Bank transfers are not enabled on this platform yet. Your available
          earnings stay in your wallet.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {showAction && canSetUp ? (
          <Button type="button" disabled={settingUp} onClick={onSetUp}>
            <CreditCard className="h-4 w-4" />
            {settingUp ? "Opening bank details…" : actionLabel}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={syncing}
          onClick={onSync}
        >
          <RefreshCw
            className={syncing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"}
          />
          {syncing ? "Refreshing…" : "Refresh status"}
        </Button>
        {account.lastSyncedAt ? (
          <span className="text-xs text-muted-foreground">
            Last checked {fmtDateTime(account.lastSyncedAt)}
          </span>
        ) : null}
      </div>

      {showAction && !canSetUp ? (
        <p className="text-xs text-muted-foreground">
          {isOwner
            ? 'You need the "Withdraw money" permission to set up payouts.'
            : "Only the agency owner can set up or change Stripe payouts."}
        </p>
      ) : null}

      {linkError ? (
        <p className="text-sm text-destructive" role="alert">
          {linkError}
        </p>
      ) : null}
      {syncError ? (
        <p className="text-sm text-destructive" role="alert">
          {syncError}
        </p>
      ) : null}
    </div>
  );
}
