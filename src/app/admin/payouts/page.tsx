"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect, useState } from "react";
import Link from "next/link";

import { Building2, ExternalLink, RefreshCw } from "lucide-react";
import {
  useAdminPayouts,
  usePayPayout,
  useRejectPayout,
  useRetryPayout,
} from "@/modules/admin/hooks/admin.hook";
import type { AdminPayout } from "@/modules/admin/types/admin.types";
import { PAYOUT_STATUSES, type PayoutStatus } from "@/shared/types/domain";
import {
  API_ERROR_CODES,
  getErrorMessage,
  isApiErrorCode,
} from "@/shared/api/errors";
import { RoleGuard } from "@/shared/auth/guard";
import { ReasonDialog } from "@/shared/components/reason-dialog";
import { EmptyState, ErrorState } from "@/shared/components/states";
import {
  payoutKindLabel,
  payoutMethodLabel,
  PayoutRailStatusBadge,
  PayoutStatusBadge,
} from "@/shared/components/wallet-labels";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { Dialog } from "@/shared/components/ui/dialog";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { formatMoneyCents } from "@/shared/utils/money";
import { cn } from "@/lib/utils";
/**
 * /admin/payouts — every payout across both rails (ADR-0008 / ADR-0012).
 * Manual bank transfers: agencies request them, an admin wires the money
 * and records the reference ("Pay" — ONE server transaction that debits the
 * wallet and marks the payout paid) or rejects with a reason. Stripe
 * payouts (settlements, check-in advances) are created by the settlement
 * engine and mirrored from Stripe: `railStatus`, the amount the bank
 * received, and the failure reason; a failed one can be retried (a new
 * payout row + debit — the failed one stays as history).
 */

const PAGE_SIZE = 20;

const TAB_LABELS: Record<PayoutStatus, string> = {
  requested: "Requested",
  processing: "Processing",
  paid: "Paid",
  rejected: "Rejected",
  failed: "Failed",
};

function fmtDateTime(iso: string | null): string {
  if (!iso) return "—";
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

export default function AdminPayoutsPage() {
  const tr = useTranslate();
  const [status, setStatus] = useState<PayoutStatus>("requested");
  const [page, setPage] = useState(1);

  const query = { status, page, pageSize: PAGE_SIZE };
  const listQuery = useAdminPayouts(query);

  const rows = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const pageCount = total > 0 ? Math.ceil(total / PAGE_SIZE) : 1;

  return (
    <RoleGuard allow={["platform_admin"]}>
      <div>
        <div>
          <h1 className="font-display text-2xl text-foreground">{tr("Payouts")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr("Wire each requested bank transfer, then record the reference here (rejecting releases the amount back to the agency). Stripe payouts run automatically — watch their rail status and retry failures.")}
          </p>
        </div>

        {/* Status tabs */}
        <div
          role="tablist"
          aria-label={tr("Payout status")}
          className="mt-6 inline-flex overflow-hidden rounded-md border border-border"
        >
          {PAYOUT_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={status === s}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
              className={cn(
                "px-4 py-2 text-sm transition-colors",
                s !== "requested" && "border-l border-border",
                status === s
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {tr(TAB_LABELS[s])}
            </button>
          ))}
        </div>

        <div className="mt-4">
          {listQuery.isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : listQuery.isError ? (
            <ErrorState
              title={tr("Could not load payouts")}
              message={listQuery.error.message}
              onRetry={() => listQuery.refetch()}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              title={tr("No {0} payouts", tr(TAB_LABELS[status].toLowerCase()))}
              description={
                status === "requested"
                  ? tr("Nothing to wire right now.")
                  : tr("Nothing to show for this status.")
              }
              className="py-12"
            />
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">
                {total}{" "}{tr("payout")}{total === 1 ? "" : "s"}
              </p>
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table
                    className={cn(
                      "w-full min-w-[1180px] border-collapse text-sm",
                      listQuery.isFetching && "opacity-60 transition-opacity",
                    )}
                  >
                    <thead>
                      <tr className="border-b border-border text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3 font-medium">{tr("Agency")}</th>
                        <th className="px-4 py-3 text-right font-medium">{tr("Amount")}</th>
                        <th className="px-4 py-3 font-medium">{tr("Method")}</th>
                        <th className="px-4 py-3 font-medium">{tr("Destination")}</th>
                        <th className="px-4 py-3 font-medium">{tr("Requested")}</th>
                        <th className="px-4 py-3 font-medium">{tr("Status")}</th>
                        <th className="px-4 py-3 text-right font-medium">{tr("Received")}</th>
                        <th className="px-4 py-3 font-medium">
                          <span className="sr-only">{tr("Actions")}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((p) => (
                        <PayoutRow key={p.id} payout={p} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {pageCount > 1 ? (
                <div className="mt-6 flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    {tr("Page")}{" "}{page}{" "}{tr("of")}{" "}{pageCount}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || listQuery.isFetching}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      {tr("Previous")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= pageCount || listQuery.isFetching}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {tr("Next")}
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}

function mapPayoutError(error: unknown): string | undefined {
  if (isApiErrorCode(error, API_ERROR_CODES.PAYOUT_NOT_PENDING)) {
    return "This payout was already decided — refresh the queue.";
  }
  if (isApiErrorCode(error, API_ERROR_CODES.INSUFFICIENT_BALANCE)) {
    return "The agency's wallet no longer covers this amount. Reject it and let them request again.";
  }
  if (isApiErrorCode(error, API_ERROR_CODES.PAYOUT_ACCOUNT_NOT_ACTIVE)) {
    return "The agency's Stripe payout account is not active — the money stays in their wallet.";
  }
  if (isApiErrorCode(error, API_ERROR_CODES.PAYOUT_RAIL_DISABLED)) {
    return "Stripe payouts are switched off in Settings.";
  }
  return undefined;
}

function PayoutRow({ payout: p }: { payout: AdminPayout }) {
  const tr = useTranslate();
  const [action, setAction] = useState<null | "pay" | "reject" | "retry">(null);
  const stripe = p.method === "stripe_connect";
  const pending = p.status === "requested" && !stripe;
  const retryable = p.status === "failed" && stripe;

  // Each hook refreshes the queue and the overview counts the row feeds.
  const pay = usePayPayout();
  const reject = useRejectPayout();

  return (
    <tr className="align-top transition-colors hover:bg-muted/40">
      <td className="px-4 py-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Building2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{p.agencyName}</p>
            <Link
              href={`/agencies/${p.agencySlug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              /{p.agencySlug}
              <ExternalLink className="h-3 w-3" />
            </Link>
            {p.requestedByName ? (
              <p className="text-xs text-muted-foreground">
                {tr("by")}{" "}{p.requestedByName}
              </p>
            ) : null}
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-foreground">
        {formatMoneyCents(p.amountCents, p.currency)}
      </td>
      <td className="px-4 py-3 text-xs text-muted-foreground">
        <p className="text-foreground">{payoutMethodLabel(p.method)}</p>
        <p>{payoutKindLabel(p.kind)}</p>
        {p.bookingId ? (
          <Link
            href={`/admin/orders/${p.bookingId}`}
            className="text-primary hover:underline"
          >
            {tr("View order")}
          </Link>
        ) : null}
      </td>
      <td className="px-4 py-3 text-xs text-muted-foreground">
        {stripe ? (
          <span>{tr("Stripe payout account")}</span>
        ) : p.bankDetails ? (
          <div className="space-y-0.5">
            <p className="text-foreground">{p.bankDetails.bankName}</p>
            <p>{p.bankDetails.accountHolder}</p>
            <p className="font-mono">
              {p.bankDetails.accountNumber} · {p.bankDetails.accountType} ·{" "}
              {p.bankDetails.currency}
            </p>
          </div>
        ) : (
          <span className="text-destructive">{tr("No bank account on file")}</span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
        {fmtDateTime(p.requestedAt)}
      </td>
      <td className="px-4 py-3">
        <div className="space-y-1">
          <PayoutStatusBadge status={p.status} />
          {p.agencyHasOpenDispute ? <p role="alert" className="text-xs text-destructive">{tr("Agency has an open payment dispute")}</p> : null}
          {p.railRef ? <p className="font-mono text-xs">{tr("Stripe reference:")}{" "}{p.railRef}</p> : null}
          {p.railStatus ? <PayoutRailStatusBadge status={p.railStatus} /> : null}
          {p.status === "paid" && p.reference ? (
            <p className="font-mono text-xs text-foreground">{p.reference}</p>
          ) : null}
          {p.status === "rejected" && p.note ? (
            <p className="max-w-56 text-xs text-destructive">{p.note}</p>
          ) : null}
          {p.status === "failed" ? (
            <p className="max-w-56 text-xs text-destructive">
              {p.failureReason ?? tr("Failed — the amount was returned to the wallet.")}
            </p>
          ) : null}
          {p.decidedAt ? (
            <p className="text-xs text-muted-foreground">
              {fmtDateTime(p.decidedAt)}
              {p.decidedByName ? ` · ${p.decidedByName}` : ""}
            </p>
          ) : null}
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground">
        {p.receivedAmount
          ? formatMoneyCents(p.receivedAmount.value, p.receivedAmount.currency)
          : "—"}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right">
        {pending ? (
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setAction("pay")}>
              {tr("Pay")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAction("reject")}
            >
              {tr("Reject")}
            </Button>
          </div>
        ) : retryable ? (
          <Button size="sm" variant="outline" onClick={() => setAction("retry")}>
            <RefreshCw className="h-3.5 w-3.5" />
            {tr("Retry")}
          </Button>
        ) : null}

        <RetryDialog
          open={action === "retry"}
          onClose={() => setAction(null)}
          payout={p}
        />

        <ReasonDialog
          open={action === "pay"}
          onClose={() => setAction(null)}
          title={tr("Mark {0} as paid?", formatMoneyCents(p.amountCents, p.currency))}
          description={tr("Confirms you wired the money to {0}. The amount leaves their wallet now.", p.agencyName)}
          field={{
            label: tr("Bank transfer reference"),
            placeholder: tr("e.g. TRX-2026-000123"),
            hint: tr("Shown to the agency on their payout history."),
            minLength: 2,
            maxLength: 120,
            singleLine: true,
          }}
          confirmLabel={tr("Mark as paid")}
          onConfirm={async (value) => {
            await pay.mutateAsync({ id: p.id, reference: value ?? "" });
          }}
          mapError={(error) => tr(mapPayoutError(error))}
        />
        <ReasonDialog
          open={action === "reject"}
          onClose={() => setAction(null)}
          title={tr("Reject this payout?")}
          description={tr("{0} goes back to {1}'s available balance.", formatMoneyCents(p.amountCents, p.currency), p.agencyName)}
          field={{
            label: tr("Reason"),
            placeholder: tr("e.g. Bank account details do not match the agency's legal name"),
            hint: tr("Shown to the agency."),
            minLength: 2,
            maxLength: 300,
          }}
          confirmLabel={tr("Reject payout")}
          destructive
          onConfirm={async (value) => {
            await reject.mutateAsync({ id: p.id, reason: value ?? "" });
          }}
          mapError={(error) => tr(mapPayoutError(error))}
        />
      </td>
    </tr>
  );
}

/** Confirmation for re-submitting a failed Stripe payout (no extra input). */
function RetryDialog({
  open,
  onClose,
  payout: p,
}: {
  open: boolean;
  onClose: () => void;
  payout: AdminPayout;
}) {
  const tr = useTranslate();
  const retry = useRetryPayout();
  const mutation = {
    isPending: retry.isPending,
    error: retry.error,
    reset: retry.reset,
    // The hook refreshes the queue; dismissing the dialog is this caller's.
    mutate: () =>
      retry.mutate(p.id, { onSuccess: onClose }),
  };
  const { reset } = mutation;
  useEffect(() => {
    if (open) reset();
  }, [open, reset]);
  const busy = mutation.isPending;

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={tr("Retry {0} to {1}?", formatMoneyCents(p.amountCents, p.currency), p.agencyName)}
      description={tr("A new Stripe payout is created and the amount leaves the agency's wallet again. This failed payout stays in the history.")}
    >
      {mutation.error ? (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {mapPayoutError(mutation.error) ??
            getErrorMessage(mutation.error, "Could not retry the payout.")}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          {tr("Keep as is")}
        </Button>
        <Button type="button" disabled={busy} onClick={() => mutation.mutate()}>
          {busy ? tr("Submitting…") : tr("Retry payout")}
        </Button>
      </div>
    </Dialog>
  );
}
