"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Landmark, Info, RefreshCw } from "lucide-react";
import Link from "next/link";
import { z } from "zod";
import { useAgencyEarnings, useAgencyPayouts, useAgencyWallet, useWithdraw, usePermission } from "@/modules/agency/hooks/agency.hook";
import { PermissionGate } from "@/modules/agency/components/permission-gate";
import { EarningsPanel } from "@/modules/agency/components/earnings-panel";
import type { AgencyWallet, LedgerEntry, Payout } from "@/shared/types/domain";
import { API_ERROR_CODES, getErrorMessage, isApiErrorCode } from "@/shared/api/errors";
import { formatMoneyCents, wholeUnitsToCents } from "@/shared/utils/money";
import { ledgerKindLabel, ledgerReasonLabel, payoutKindLabel, payoutMethodLabel, PayoutRailStatusBadge, PayoutStatusBadge } from "@/shared/components/wallet-labels";
import { EmptyState, ErrorState, LoadingState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Dialog } from "@/shared/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Earnings and withdrawals; bank setup lives separately in Settings > Wallet. */
export default function AgencyEarningsPage() {
  return <PermissionGate permission="wallet:view"><EarningsBody /></PermissionGate>;
}

const TABS = [
  { key: "earnings", label: "Earnings history" },
  { key: "transfers", label: "Transfers" },
  { key: "movements", label: "All movements" },
] as const;

function EarningsBody() {
  const qc = useQueryClient();
  const { can } = usePermission();
  const walletQuery = useAgencyWallet();
  const payoutsQuery = useAgencyPayouts();
  const earningsQuery = useAgencyEarnings();
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("earnings");
  if (walletQuery.isPending) return <LoadingState label="Loading earnings…" />;
  if (walletQuery.isError) return <ErrorState title="Could not load earnings" message={walletQuery.error.message} onRetry={() => walletQuery.refetch()} />;
  const wallet = walletQuery.data;
  const currency = wallet.account.currency;
  const earnings = earningsQuery.data;

  return (
    <div className="w-full space-y-7">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Your business</p><h1 className="font-display text-3xl text-foreground">Earnings</h1><p className="mt-2 text-sm text-muted-foreground">Your rental income, available funds and transfers in one place.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          {can("wallet:withdraw") ? <Button onClick={() => setWithdrawOpen(true)}><ArrowUpRight className="h-4 w-4" />Withdraw</Button> : null}
          <Button variant="ghost" size="icon" aria-label="Refresh earnings" disabled={walletQuery.isFetching || payoutsQuery.isFetching || earningsQuery.isFetching} onClick={() => { void walletQuery.refetch(); void payoutsQuery.refetch(); void earningsQuery.refetch(); void qc.invalidateQueries({queryKey:["agency","earnings-activity"]}); void qc.invalidateQueries({queryKey:["agency","earnings-activity-bounds"]}); }}><RefreshCw className="h-4 w-4" /></Button>
        </div>
      </header>

      {wallet.account.balanceCents < 0 ? <div role="status" className="flex gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning"><Info className="h-5 w-5 shrink-0" /><p>Nothing is charged to your bank. This balance is taken out of your next settlement. The movements below show where it came from.</p></div> : null}

      <div className="space-y-6">
        <section aria-labelledby="available-heading" className="grid overflow-hidden rounded-2xl border border-border bg-surface lg:grid-cols-[1.2fr_1fr]">
          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3"><h2 id="available-heading" className="text-sm font-medium text-muted-foreground">Available to withdraw</h2><span className="rounded-md bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary">{currency}</span></div>
            <p className="mt-4 text-5xl font-semibold tracking-tight tabular-nums text-primary sm:text-6xl">{formatMoneyCents(wallet.availableCents, currency)}</p>
            <p className="mt-3 text-sm text-muted-foreground">Released earnings you can transfer to your connected account.</p>
          </div>
          <dl className="grid grid-cols-2 divide-x divide-border border-t border-border bg-muted/30 lg:border-l lg:border-t-0">
            <div className="p-5 sm:px-8"><dt className="text-xs font-medium text-muted-foreground">On hold</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{earnings ? formatMoneyCents(earnings.heldCents, currency) : "—"}</dd><p className="mt-1 text-xs text-muted-foreground">Waiting for cancellation windows</p></div>
            <div className="p-5 sm:px-8"><dt className="text-xs font-medium text-muted-foreground">Upcoming earnings</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{earnings ? formatMoneyCents(earnings.pendingCents, currency) : "—"}</dd><p className="mt-1 text-xs text-muted-foreground">Available after rentals settle</p></div>
          </dl>
          {wallet.pendingPayoutCents > 0 ? <p className="border-t border-border px-6 py-3 text-xs text-muted-foreground">{formatMoneyCents(wallet.pendingPayoutCents, currency)} reserved by an earlier transfer.</p> : null}
        </section>
        {can("wallet:withdraw") ? <WithdrawDialog wallet={wallet} open={withdrawOpen} onClose={() => setWithdrawOpen(false)} onStarted={() => setTab("transfers")} /> : null}
      </div>

      <section>
        <div role="tablist" aria-label="Earnings records" className="mb-5 flex gap-6 overflow-x-auto border-b border-border">
          {TABS.map(item => <button key={item.key} id={`tab-${item.key}`} role="tab" aria-selected={tab===item.key} aria-controls={`panel-${item.key}`} onClick={() => setTab(item.key)} className={cn("shrink-0 border-b-2 px-1 py-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",tab===item.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{item.label}</button>)}
        </div>
        <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "earnings" ? <EarningsPanel showTotals={false} /> : tab === "transfers" ? (
            payoutsQuery.isPending ? <LoadingState label="Loading transfers…" /> : payoutsQuery.isError ? <ErrorState title="Could not load transfers" message={payoutsQuery.error.message} onRetry={() => payoutsQuery.refetch()} /> : payoutsQuery.data.length ? <PayoutsTable payouts={payoutsQuery.data} /> : <EmptyState title="No transfers yet" description="Withdraw available funds to your connected account. You can follow each transfer here." />
          ) : wallet.entries.length ? <LedgerList entries={wallet.entries} currency={currency} /> : <EmptyState title="No movements yet" description="Your rental earnings and transfers will appear here." />}
        </div>
      </section>
    </div>
  );
}

// ── request payout ───────────────────────────────────────────────────────────

/** Backend `RequestPayoutDto`: `@Min(1000)` cents. */
const MIN_PAYOUT_CENTS = 1000;

function WithdrawDialog({ wallet, open, onClose, onStarted }: { wallet: AgencyWallet; open: boolean; onClose: () => void; onStarted: () => void }) {
  const mutation = useWithdraw();
  const [choice, setChoice] = useState<"all" | "specific">("all");
  const [specific, setSpecific] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Payout | null>(null);
  const [attempt, setAttempt] = useState<{ amountCents: number; withdrawalId: string } | null>(null);
  const [ready, setReady] = useState(false);
  const storageKey = `cibaura.withdrawal.${wallet.account.id}`;
  const available = wallet.availableCents;
  const currency = wallet.account.currency;
  const verifiedDestination = wallet.payoutAccount?.status === "active" && !!wallet.payoutAccount.payoutMethod;
  const connected = verifiedDestination && wallet.payoutAccount?.onboardingAvailable;
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = z.object({ amountCents: z.number().int().min(MIN_PAYOUT_CENTS), withdrawalId: z.string().uuid() }).safeParse(JSON.parse(saved));
        if (parsed.success) setAttempt(parsed.data);
      }
      setReady(true);
    } catch { setReady(false); }
  }, [storageKey]);
  const amount = attempt ? (attempt.amountCents / 100).toFixed(2) : choice === "all" ? (available / 100).toFixed(2) : specific;
  function close() { if (mutation.isPending) return; onClose(); setDone(null); setError(null); }
  function submit(event: React.FormEvent) {
    event.preventDefault(); setError(null);
    if (!attempt) {
      const parsed = z.string().trim().regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount with up to two decimals.").safeParse(amount);
      if (!parsed.success) { setError("Enter a valid amount with up to two decimals."); return; }
      const cents = wholeUnitsToCents(Number(parsed.data));
      if (cents < MIN_PAYOUT_CENTS || cents > available) { setError(`Choose an amount from ${formatMoneyCents(MIN_PAYOUT_CENTS,currency)} to ${formatMoneyCents(available,currency)}.`); return; }
    }
    const retrying = !!attempt;
    const input = attempt ?? { amountCents: wholeUnitsToCents(Number(amount)), withdrawalId: crypto.randomUUID() };
    try { sessionStorage.setItem(storageKey, JSON.stringify(input)); } catch { setReady(false); setError("Enable browser session storage before starting a transfer."); return; }
    setAttempt(input);
    mutation.mutate(input, {
      onSuccess: payout => { sessionStorage.removeItem(storageKey); setAttempt(null); setDone(payout); onStarted(); },
      onError: failure => {
        if (!retrying && [API_ERROR_CODES.PAYOUT_ACCOUNT_NOT_ACTIVE, API_ERROR_CODES.INSUFFICIENT_BALANCE, API_ERROR_CODES.PAYMENT_DISPUTED].some(code => isApiErrorCode(failure,code))) { sessionStorage.removeItem(storageKey); setAttempt(null); }
      },
    });
  }
  const disabled = mutation.isPending || !!attempt || !connected;
  return <Dialog open={open} onClose={close} title="Withdraw earnings" description="Choose how much of your available balance to transfer.">
    {done ? <div className="space-y-5"><div role="status" className="rounded-xl border border-border bg-muted/30 p-5"><p className="text-2xl font-semibold">{formatMoneyCents(done.amountCents,done.currency)}</p><p className="mt-2 text-sm">{done.status === "paid" ? "Transfer delivered." : done.status === "failed" ? "The transfer failed. Check its details in Transfers." : "Transfer started. Follow its progress in Transfers."}</p><p className="mt-2 text-xs text-muted-foreground">Arrival time depends on the provider and your bank.</p></div><Button onClick={close} className="w-full">Done</Button></div> : <form onSubmit={submit} className="space-y-5">
      <div className="flex items-center justify-between rounded-xl bg-muted/50 p-4"><span className="text-sm text-muted-foreground">Available to withdraw</span><strong className="text-2xl tabular-nums text-primary">{formatMoneyCents(available,currency)}</strong></div>
      {!connected && !attempt ? <div role="alert" className="space-y-3 rounded-xl border border-warning/30 bg-warning-soft p-4"><p className="text-sm font-medium">{verifiedDestination ? "Bank transfers are currently unavailable. Your available funds remain in your account." : "You must register and verify a withdrawal account to continue."}</p><Link href="/agency/settings/wallet" className="inline-flex items-center gap-2 text-sm font-semibold text-primary underline">{verifiedDestination ? "View Wallet settings" : "Set up withdrawal account"}<ArrowUpRight className="h-4 w-4" /></Link></div> : null}
      <fieldset disabled={disabled} className="space-y-3 disabled:opacity-60"><legend className="mb-3 text-sm font-medium">Amount to withdraw</legend><label className={cn("flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-4",choice==="all"?"border-primary bg-primary/5":"border-border")}><span className="flex items-center gap-3"><input type="radio" name="withdraw-choice" value="all" checked={choice==="all"} onChange={()=>setChoice("all")} />All available funds</span><span className="text-sm font-semibold tabular-nums">{formatMoneyCents(available,currency)}</span></label><label className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-4",choice==="specific"?"border-primary bg-primary/5":"border-border")}><input type="radio" name="withdraw-choice" value="specific" checked={choice==="specific"} onChange={()=>setChoice("specific")} />A specific amount</label>{choice==="specific" ? <div className="space-y-2"><Label htmlFor="withdraw-specific">Amount ({currency})</Label><Input id="withdraw-specific" inputMode="decimal" placeholder="0.00" value={specific} onChange={e=>setSpecific(e.target.value)} /></div> : null}</fieldset>
      {!attempt && wallet.payoutAccount?.payoutMethod ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Landmark className="h-4 w-4" />To {wallet.payoutAccount.payoutMethod.bankName ?? "your account"} · •••• {wallet.payoutAccount.payoutMethod.last4}</p> : null}
      <p className="text-xs text-muted-foreground">Minimum withdrawal: {formatMoneyCents(MIN_PAYOUT_CENTS,currency)}. Held and upcoming earnings cannot be withdrawn.</p>
      {attempt ? <p className="text-sm">Checking the same withdrawal of {formatMoneyCents(attempt.amountCents,currency)}. Retrying does not send it twice.</p> : null}
      {error || mutation.isError ? <p role="alert" className="text-sm text-destructive">{error ?? getErrorMessage(mutation.error,"Could not confirm the transfer. Retry to check the same withdrawal.")}</p> : null}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>Cancel</Button><Button type="submit" disabled={!ready || mutation.isPending || (!attempt && (!connected || available < MIN_PAYOUT_CENTS))}>{mutation.isPending ? "Starting transfer…" : attempt ? "Check / retry transfer" : "Confirm withdrawal"}</Button></div>
    </form>}
  </Dialog>;
}

// ── payouts table ────────────────────────────────────────────────────────────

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

/** The one line of context a payout row carries: reference, reason or failure. */
function payoutNote(p: Payout): React.ReactNode {
  if (p.status === "paid" && p.reference) {
    return <span className="font-mono text-xs text-foreground">{p.reference}</span>;
  }
  if (p.status === "rejected" && p.note) {
    return <span className="text-destructive">{p.note}</span>;
  }
  if (p.status === "failed") {
    return (
      <span className="text-destructive">
        {p.failureReason ?? "Failed — the amount was returned to your balance."}
      </span>
    );
  }
  return "—";
}

function PayoutsTable({ payouts }: { payouts: Payout[] }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3 font-medium">Started</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Method</th>
              <th className="px-4 py-3 font-medium">Kind</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Received</th>
              <th className="px-4 py-3 font-medium">Reference / reason</th>
              <th className="px-4 py-3 font-medium">Completed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {payouts.map((p) => (
              <tr key={p.id} className="align-top">
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                  {fmtDateTime(p.requestedAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                  {formatMoneyCents(p.amountCents, p.currency)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                  {payoutMethodLabel(p.method)}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  <div className="space-y-0.5">
                    <p>{payoutKindLabel(p.kind)}</p>
                    {p.bookingId ? (
                      <Link
                        href={`/agency/requests/${p.bookingId}`}
                        className="text-xs text-primary hover:underline"
                      >
                        View booking
                      </Link>
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col items-start gap-1">
                    <PayoutStatusBadge status={p.status} />
                    {p.railStatus ? (
                      <PayoutRailStatusBadge status={p.railStatus} />
                    ) : null}
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground">
                  {p.receivedAmount
                    ? formatMoneyCents(
                        p.receivedAmount.value,
                        p.receivedAmount.currency,
                      )
                    : "—"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{payoutNote(p)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                  {fmtDateTime(p.decidedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ── ledger ───────────────────────────────────────────────────────────────────

function LedgerList({
  entries,
  currency,
}: {
  entries: LedgerEntry[];
  currency: string;
}) {
  return (
    <div className="divide-y divide-border rounded-[var(--radius)] border border-border bg-surface">
      {entries.map((e) => {
        const credit = e.amountCents >= 0;
        return (
          <div
            key={e.id}
            className="flex items-center justify-between gap-3 p-3 text-sm"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {ledgerKindLabel(e.kind)}
                </span>
                {e.bookingId ? (
                  <Link
                    href={`/agency/requests/${e.bookingId}`}
                    className="text-xs text-primary hover:underline"
                  >
                    View booking
                  </Link>
                ) : null}
              </div>
              {ledgerReasonLabel(e.description) ? (
                <p className="mt-1 truncate font-medium text-foreground">
                  {ledgerReasonLabel(e.description)}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {fmtDateTime(e.createdAt)}
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 font-semibold tabular-nums",
                credit ? "text-success" : "text-destructive",
              )}
            >
              {credit ? "+" : "−"}
              {formatMoneyCents(Math.abs(e.amountCents), currency)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
