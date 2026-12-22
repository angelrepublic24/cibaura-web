"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import Link from "next/link";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useAdminRevenue } from "@/modules/admin/hooks/admin.hook";
import type {
  AdminRevenueEntry,
  AdminRevenueQuery,
} from "@/modules/admin/types/admin.types";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { formatMoneyCents } from "@/shared/utils/money";
import { cn } from "@/lib/utils";
/**
 * /admin/revenue — platform earnings. The platform wallet (a singleton
 * WalletAccount, ownerType = PLATFORM) is credited each booking's
 * commissionCents on settle; its balance + ledger ARE the platform's revenue.
 *
 * The three header totals (balance / this-month / all-time) come straight from
 * the wallet and are NOT affected by the date filter — the filter narrows only
 * the ledger list below (half-open [from, to), `to` exclusive), mirroring the
 * backend GET /admin/revenue contract.
 */
export default function AdminRevenuePage() {
  const tr = useTranslate();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Half-open range: `from` must be strictly before `to`. On an invalid range
  // we query unfiltered and surface a warning instead of firing a query that
  // can only ever return nothing.
  const rangeInvalid = from !== "" && to !== "" && from >= to;
  const effective: AdminRevenueQuery = rangeInvalid
    ? {}
    : { from: from || undefined, to: to || undefined };
  const rangeApplied = !rangeInvalid && (from !== "" || to !== "");

  const query = useAdminRevenue(effective);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">{tr("Revenue")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {tr("Platform earnings — commission credited to the platform wallet on every settled booking.")}
        </p>
      </div>

      {/* Date filter (narrows the ledger only; totals are all-time) */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 p-4">
          <div className="space-y-1.5">
            <Label htmlFor="from" className="text-xs">
              {tr("From")}
            </Label>
            <Input
              id="from"
              type="date"
              className="w-[170px]"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="to" className="text-xs">
              {tr("To")}{" "}<span className="text-muted-foreground">{tr("(exclusive)")}</span>
            </Label>
            <Input
              id="to"
              type="date"
              className="w-[170px]"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          {from || to ? (
            <Button
              variant="outline"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
            >
              {tr("Clear")}
            </Button>
          ) : null}
          {query.isFetching && !query.isLoading ? (
            <span className="pb-2.5 text-xs text-muted-foreground">
              {tr("Updating…")}
            </span>
          ) : null}
          {rangeInvalid ? (
            <p className="w-full text-sm text-red-600">
              {tr("“From” must be before “To”. Showing all entries until the range is fixed.")}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {query.isLoading ? (
        <LoadingState label={tr("Loading revenue…")} />
      ) : query.isError ? (
        <ErrorState
          title={tr("Could not load revenue")}
          message={query.error.message}
          onRetry={() => query.refetch()}
        />
      ) : query.data ? (
        <>
          {/* Totals (straight from the platform wallet; not date-filtered) */}
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label={tr("Platform balance")}
              value={formatMoneyCents(
                query.data.balanceCents,
                query.data.currency,
              )}
              hint={tr("Current platform wallet balance")}
            />
            <StatCard
              label={tr("This month")}
              value={formatMoneyCents(
                query.data.thisMonthCents,
                query.data.currency,
              )}
              hint={tr("Commission earned this month")}
            />
            <StatCard
              label={tr("All time")}
              value={formatMoneyCents(
                query.data.allTimeCents,
                query.data.currency,
              )}
              hint={tr("Total commission earned")}
            />
          </div>

          {/* Ledger */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{tr("Ledger")}</h2>
              <span className="text-xs text-muted-foreground">
                {query.data.entries.length}{" "}
                {query.data.entries.length === 1 ? tr("entry") : tr("entries")}
                {rangeApplied ? " " + tr("in range") : ""}
              </span>
            </div>

            {query.data.entries.length === 0 ? (
              <EmptyState
                title={tr("No ledger entries")}
                description={
                  rangeApplied
                    ? tr("No platform earnings fall in this date range.")
                    : tr("The platform wallet has no entries yet — commission appears here as bookings settle.")
                }
              />
            ) : (
              <Card>
                <CardContent className="p-0">
                  <ul className="divide-y divide-border">
                    {query.data.entries.map((entry) => (
                      <LedgerRow
                        key={entry.id}
                        entry={entry}
                        currency={query.data.currency}
                      />
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
          {value}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

/** ISO datetime → "Aug 1, 2026, 3:04 PM". */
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

function LedgerRow({
  entry,
  currency,
}: {
  entry: AdminRevenueEntry;
  currency: string;
}) {
  const tr = useTranslate();
  const credit = entry.amountCents >= 0;
  const Icon = credit ? ArrowUpRight : ArrowDownRight;
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-3.5">
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
            credit
              ? "bg-success-soft text-success"
              : "bg-red-50 text-red-700",
          )}
          aria-hidden
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {tr(entry.description)}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            <span>{fmtDateTime(entry.createdAt)}</span>
            {entry.bookingId ? (
              <>
                <span aria-hidden>·</span>
                <Link
                  href={`/admin/orders/${entry.bookingId}`}
                  className="font-medium text-primary hover:underline"
                >
                  {tr("Booking #")}{entry.bookingId.slice(0, 8)}
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </div>
      <span
        className={cn(
          "shrink-0 text-sm font-semibold tabular-nums",
          credit ? "text-success" : "text-red-700",
        )}
      >
        {credit ? "+" : "−"}
        {formatMoneyCents(Math.abs(entry.amountCents), currency)}
      </span>
    </li>
  );
}
