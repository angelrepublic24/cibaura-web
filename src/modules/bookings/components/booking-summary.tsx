"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import {
  PriceBreakdown,
  type PriceBreakdownViewer,
} from "@/shared/components/price-breakdown";

import { Check } from "lucide-react";
import {
  BOOKING_HAPPY_PATH,
  BOOKING_TERMINAL_STATES,
  type Booking,
} from "@/shared/types/domain";
import { closedBookingReason } from "@/shared/utils/booking-reasons";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Role-agnostic booking summary cards, shared by the CUSTOMER detail
 * (/account/bookings/[id]) and the AGENCY detail (/agency/requests/[id]).
 * Anything role-specific (cancel, review, lifecycle actions) stays in the
 * respective detail component.
 */

/** Happy-path timeline with the current state highlighted; terminal
 *  branches (rejected/expired/cancelled) render as a banner instead. */
export function StateTimeline({ booking }: { booking: Booking }) {
  const tr = useTranslate();
  const isTerminal = BOOKING_TERMINAL_STATES.includes(booking.state);
  const currentIdx = BOOKING_HAPPY_PATH.indexOf(booking.state);
  const reason = closedBookingReason(booking);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{tr("Booking progress")}</CardTitle>
      </CardHeader>
      <CardContent>
        {isTerminal ? (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {tr("This booking ended as")}{" "}<strong>{tr(booking.state.charAt(0).toUpperCase() + booking.state.slice(1))}</strong>
            {reason ? ` — ${reason}` : ""}.
          </div>
        ) : (
          <ol className="flex flex-wrap items-center gap-2">
            {BOOKING_HAPPY_PATH.map((state, i) => {
              const done = i < currentIdx;
              const current = i === currentIdx;
              return (
                <li key={state} className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-full border text-xs",
                      done && "border-primary bg-primary text-primary-foreground",
                      current && "border-primary text-primary",
                      !done && !current && "border-border text-muted-foreground",
                    )}
                  >
                    {done ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  <span
                    className={cn(
                      "text-sm capitalize",
                      current ? "font-semibold" : "text-muted-foreground",
                    )}
                  >
                    {tr(state.charAt(0).toUpperCase() + state.slice(1))}
                  </span>
                  {i < BOOKING_HAPPY_PATH.length - 1 ? (
                    <span className="mx-1 h-px w-6 bg-border" />
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Frozen server-side pricing snapshot, rendered verbatim. `viewer` decides
 * which half of it is legible: the customer detail passes `renter` (no
 * commission line, markup already inside the daily rate), the agency detail
 * passes `host` (their own base rate plus what the platform takes).
 */
export function PricingCard({
  booking,
  viewer,
}: {
  booking: Booking;
  viewer: PriceBreakdownViewer;
}) {
  const tr = useTranslate();
  const p = booking.pricing;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{tr("Price breakdown")}</CardTitle>
      </CardHeader>
      <CardContent>
        <PriceBreakdown
          pricing={p}
          viewer={viewer}
          deposit={{
            cents: booking.depositCents,
            required: booking.depositRequired,
          }}
        />
        <p className="mt-2 text-xs text-muted-foreground">
          {tr("Snapshot frozen at request time — computed by the server.")}
        </p>
      </CardContent>
    </Card>
  );
}
