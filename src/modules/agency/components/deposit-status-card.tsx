"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { ShieldCheck } from "lucide-react";
import { DepositStatusBadge } from "@/shared/components/claim-deposit-labels";
import type { BookingDetail, DepositDto } from "@/shared/types/domain";
import { formatDateTime } from "@/shared/utils/dates";
import { formatMoneyCents } from "@/shared/utils/money";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { cn } from "@/lib/utils";

type Tone = "info" | "warning" | "success" | "danger";

const TONE_CLASS: Record<Tone, string> = {
  info: "border-border bg-muted/60 text-muted-foreground",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  danger: "border-red-200 bg-red-50 text-red-800",
};

/** Agency-facing copy per deposit status (ADR-0013); amounts from the DTO. */
function describeDeposit(
  deposit: DepositDto,
  amount: string,
  tr: ReturnType<typeof useTranslate>,
): { tone: Tone; title: string; body: string } {
  switch (deposit.status) {
    case "pending_hold":
      return {
        tone: "info",
        title: tr("Placing the hold"),
        body: tr("Cibaura is requesting a hold of {0} on the customer’s card. You can complete check-in once the bank confirms it. This page updates automatically.", amount),
      };
    case "requires_action":
      return {
        tone: "warning",
        title: tr("The customer's bank needs a verification step"),
        body: tr("Ask the customer to verify the {0} hold in their banking app. Check-in is available once the bank confirms the hold.", amount),
      };
    case "held":
      return {
        tone: "success",
        title: tr("The bank is holding {0} on the customer’s card", amount),
        body: deposit.captureBefore
          ? tr("The bank releases the hold after check-out unless you report damage. If the rental continues past {0}, the hold renews automatically on the same card.", formatDateTime(deposit.captureBefore, tr.language))
          : tr("The bank releases the hold after check-out unless you report damage."),
      };
    case "reauthorizing":
      return {
        tone: "info",
        title: tr("Renewing the hold"),
        body: tr("The current hold is about to expire. Cibaura is requesting a new hold of {0} on the same card. No action is needed.", amount),
      };
    case "released":
      return {
        tone: "info",
        title: tr("Deposit released"),
        body: tr("The {0} hold was released because no damage was reported or no claim was filed in time.", amount),
      };
    case "captured":
      return {
        tone: "success",
        title: tr("Deposit captured for the approved claim"),
        body: tr("Cibaura collected {0} of the {1} deposit. This amount goes to your wallet at settlement. Any remaining hold was released.", formatMoneyCents(deposit.capturedCents, deposit.currency), amount),
      };
    case "failed":
      return {
        tone: "danger",
        title: tr("The hold failed"),
        body: tr("The bank declined the {0} hold. The customer can try another saved card from their booking. Confirm the hold before completing check-in.", amount),
      };
    case "lapsed":
      return {
        tone: "danger",
        title: tr("The hold expired"),
        body: tr("The {0} hold expired before renewal. You can still file a damage claim within the allowed period. Our team handles collection outside the platform.", amount),
      };
    case "waived":
      return {
        tone: "info",
        title: tr("No deposit on this booking"),
        body: tr("Counter sales and cars without a deposit have nothing to hold."),
      };
    default:
      return {
        tone: "info",
        title: tr("Deposit status · {0}", deposit.status),
        body: tr("This booking has a {0} deposit.", amount),
      };
  }
}

/**
 * The security deposit as the HOST sees it (ADR-0013): the amount frozen on
 * the booking before check-in, then the server's hold status verbatim —
 * with what it means for the check-in, the claim and the payout. Nothing
 * here is derived; the customer's own card actions live on their side.
 */
export function DepositStatusCard({ booking }: { booking: BookingDetail }) {
  const tr = useTranslate();
  const deposit = booking.deposit;
  const currency = booking.pricing.currency;

  if (!deposit) {
    const upcoming =
      booking.depositRequired &&
      (booking.state === "requested" || booking.state === "accepted");
    if (!upcoming) return null;
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {tr("Security deposit")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {tr("A deposit of")}{" "}
          <span className="font-medium text-foreground">
            {formatMoneyCents(booking.depositCents, currency)}
          </span>{" "}
          {tr("is held on the customer's card when you start the check-in. It is released after check-out unless you flag damage and file a claim.")}
        </CardContent>
      </Card>
    );
  }

  const amount = formatMoneyCents(deposit.amountCents, deposit.currency);
  const copy = describeDeposit(deposit, amount, tr);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {tr("Security deposit ·")}{" "}{amount}
          </CardTitle>
          <DepositStatusBadge status={deposit.status} />
        </div>
      </CardHeader>
      <CardContent>
        <div
          className={cn("rounded-[var(--radius-sm)] border p-4 text-sm", TONE_CLASS[copy.tone])}
          role="status"
        >
          <p className="font-semibold">{copy.title}</p>
          <p className="mt-1">{copy.body}</p>
        </div>
      </CardContent>
    </Card>
  );
}
