"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { Clock, Receipt } from "lucide-react";
import { settlementCaseLabel } from "@/shared/utils/lifecycle-labels";
import type { BookingDetail, SettlementDto } from "@/shared/types/domain";
import { useNow } from "@/shared/hooks/use-now";
import { formatMoneyCents } from "@/shared/utils/money";
import { formatDateTime, formatRemaining } from "@/shared/utils/dates";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

/**
 * How the money of a closed (or closing) booking was resolved (ADR-0012):
 * the server's settlement case, its breakdown lines and the refund /
 * retention / claim figures — rendered verbatim (invariant #9: clients
 * never compute refunds). Before a settlement row exists on a returned
 * booking it explains the dispute window instead.
 */
export function SettlementCard({ booking }: { booking: BookingDetail }) {
  const tr = useTranslate();
  const settlement = booking.settlement;

  if (!settlement) {
    if (booking.state !== "returned") return null;
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4" />
            {tr("Settlement")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {tr("The car is back.")}{" "}{booking.agency.name}{" "}{tr("has a short dispute window to report damage; once it closes without a claim, your deposit hold is released and the booking settles automatically. Any refund due — for example after an early return — appears here.")}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4" />
            {tr("Settlement")}
          </CardTitle>
          <Badge
            variant={settlement.status === "finalized" ? "success" : "warning"}
          >
            {settlement.status === "finalized" ? tr("Finalized") : tr("Pending")}
          </Badge>
        </div>
        <CardDescription>
          {tr(settlementCaseLabel(settlement.case))}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <SettlementTiming settlement={settlement} />

        {settlement.breakdown.length > 0 ? (
          <dl className="space-y-1 rounded-[var(--radius-sm)] border border-border p-3">
            {settlement.breakdown.map((line, i) => (
              <div
                key={`${line.code}-${i}`}
                className="flex justify-between gap-4"
              >
                <dt className="text-muted-foreground">{tr(line.label)}</dt>
                <dd className="font-medium text-foreground">
                  {formatMoneyCents(line.amountCents, booking.pricing.currency)}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        <RefundSummary booking={booking} settlement={settlement} />
      </CardContent>
    </Card>
  );
}

function SettlementTiming({ settlement }: { settlement: SettlementDto }) {
  const tr = useTranslate();
  const now = useNow();
  if (settlement.status === "finalized") {
    return settlement.finalizedAt ? (
      <p className="text-xs text-muted-foreground">
        {tr("Finalized on")}{" "}{formatDateTime(settlement.finalizedAt, tr.language)}.
      </p>
    ) : null;
  }
  if (!settlement.disputeWindowEndsAt) return null;
  const ends = new Date(settlement.disputeWindowEndsAt).getTime();
  const remaining = Number.isNaN(ends) ? null : ends - now;
  return (
    <p className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-border bg-muted/60 p-3 text-muted-foreground">
      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
      <span>
        {remaining !== null && remaining > 0
          ? tr("The dispute window closes in {0} ({1}). The booking settles automatically afterwards unless a damage claim is open.", formatRemaining(remaining), formatDateTime(settlement.disputeWindowEndsAt, tr.language))
          : tr("The dispute window closed on {0}; the settlement is being finalized.", formatDateTime(settlement.disputeWindowEndsAt, tr.language))}
      </span>
    </p>
  );
}

/** The refund / retention story for the customer, from the server's figures. */
function RefundSummary({
  booking,
  settlement,
}: {
  booking: BookingDetail;
  settlement: SettlementDto;
}) {
  const tr = useTranslate();
  const currency = booking.pricing.currency;
  const refund = formatMoneyCents(settlement.refundCents, currency);

  let explanation: string;
  switch (settlement.case) {
    case "completed":
      explanation =
        settlement.refundCents > 0
          ? "The rental completed; the amount below is returned to your card."
          : "The rental completed as booked — no refund is due.";
      break;
    case "early_return":
      explanation = tr("You returned the car early. The refund accounts for unused days, the early return policy and nonrefundable delivery fees.");
      break;
    case "cancelled_free":
      explanation =
        "Cancelled within the free window — the full amount goes back to your card.";
      break;
    case "cancelled_late":
      explanation = tr("The late cancellation fee was {0}. The rest is refunded.", formatMoneyCents(settlement.retentionCents, currency));
      break;
    case "cancelled_by_host":
      explanation =
        "The host cancelled this booking — the full amount is refunded to your card.";
      break;
    case "cancelled_mid_rental":
      explanation =
        "The booking was cancelled during the rental; the refund below was decided by our team.";
      break;
    case "cancelled_requested":
      explanation =
        "Cancelled before the host accepted: the card hold was released and nothing was charged.";
      break;
    default:
      explanation = "Refund and retention as computed by the platform.";
  }

  return (
    <div className="space-y-2">
      <dl className="space-y-1.5 rounded-[var(--radius-sm)] bg-muted/60 p-3">
        <div className="flex items-center justify-between">
          <dt>{tr("Host net")}</dt>
          <dd>{formatMoneyCents(settlement.hostNetCents, currency)}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt>{tr("Platform net")}</dt>
          <dd>{formatMoneyCents(settlement.platformNetCents, currency)}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt>{tr("Tax allocated to the tax authority")}</dt>
          <dd>{formatMoneyCents(settlement.taxCents, currency)}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-muted-foreground">{tr("Refunded to your card")}</dt>
          <dd className="text-lg font-semibold text-foreground">{refund}</dd>
        </div>
        {settlement.retentionCents > 0 ? (
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">
              {tr("Retained amount")}
            </dt>
            <dd className="font-medium text-red-700">
              {formatMoneyCents(settlement.retentionCents, currency)}
            </dd>
          </div>
        ) : null}
        {settlement.earlyReturnRefundCents > 0 ? (
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">
              {tr(settlement.unusedDays === 1 ? "Early return refund for {0} unused day" : "Early return refund for {0} unused days", settlement.unusedDays)}
            </dt>
            <dd className="font-medium text-foreground">
              {formatMoneyCents(settlement.earlyReturnRefundCents, currency)}
            </dd>
          </div>
        ) : null}
        {settlement.claimCents > 0 ? (
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">
              {tr("Damage claim captured from your deposit")}
            </dt>
            <dd className="font-medium text-red-700">
              {formatMoneyCents(settlement.claimCents, currency)}
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="text-xs text-muted-foreground">
        {tr(explanation)}
        {settlement.refundCents > 0
          ? " " + tr("Refunds go back to the original card within a few business days.")
          : ""}
      </p>
    </div>
  );
}
