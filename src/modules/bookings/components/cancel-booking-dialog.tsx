"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { sameCancellationQuote } from "@/modules/bookings/helpers/cancellation-quote";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle } from "lucide-react";
import {
  useCancelBooking,
  useCancellationQuote,
} from "@/modules/bookings/hooks/bookings.hook";
import { BOOKING_REASON_MAX, cancelBookingSchema } from "@/modules/bookings/schema/bookings.schema";
import type { CancelBookingFormValues } from "@/modules/bookings/types/bookings.types";
import {
  API_ERROR_CODES,
  getErrorMessage,
  isApiErrorCode,
} from "@/shared/api/errors";
import type { Booking, CancellationQuoteDto } from "@/shared/types/domain";
import { formatMoneyCents } from "@/shared/utils/money";
import { formatDateTime } from "@/shared/utils/dates";
import { Button } from "@/shared/components/ui/button";
import { Dialog } from "@/shared/components/ui/dialog";
import { Label } from "@/shared/components/ui/label";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Textarea } from "@/shared/components/ui/textarea";

/** Explain the server quote for this booking, even if today's policy differs. */
function tierExplanation(
  quote: CancellationQuoteDto,
  tr: ReturnType<typeof useTranslate>,
): string {
  if (quote.tier === "late" || quote.retainedCents > 0) {
    return tr("The free cancellation period has ended. The amounts above apply to this booking.");
  }
  if (quote.freeUntil) {
    return tr("Free cancellation until {0}. You get the full amount back.", formatDateTime(quote.freeUntil, tr.language));
  }
  return tr("Free cancellation. You get the full amount back.");
}

/**
 * Customer cancellation confirmation. Before anything is sent, the dialog
 * fetches `GET /bookings/:id/cancellation-quote` and shows the SERVER's
 * refund / retained amounts (never derived from the policy percentages
 * client-side). Confirming posts `POST /bookings/:id/cancel { reason }`.
 * A 409 CANCELLATION_WINDOW_CLOSED (or a `closed` tier on the quote) means
 * the booking can no longer be cancelled online (the customer contacts the
 * agency instead).
 */
export function CancelBookingDialog({
  booking,
  open,
  onClose,
}: {
  booking: Booking;
  open: boolean;
  onClose: () => void;
}) {
  const tr = useTranslate();

  // The quote depends on "now" (the window closes on a clock); the hook
  // never serves it stale.
  const quoteQuery = useCancellationQuote(booking.id, open);

  const form = useForm<CancelBookingFormValues>({
    resolver: zodResolver(cancelBookingSchema),
    defaultValues: { reason: "" },
  });

  // The hook refreshes the booking and the customer's list; dismissing the
  // dialog is this caller's business.
  const mutation = useCancelBooking(booking.id);

  const [checking, setChecking] = useState(false);
  const [quoteChanged, setQuoteChanged] = useState(false);
  const attempt = useRef<symbol | null>(null);
  useEffect(() => () => { attempt.current = null; }, [booking.id, open]);

  async function submit(values: CancelBookingFormValues) {
    const shown = quoteQuery.data;
    if (
      !open || !shown || shown.tier === "closed" || !quoteQuery.isSuccess ||
      quoteQuery.fetchStatus !== "idle" || attempt.current || mutation.isPending
    ) return;
    const request = Symbol("confirm-cancellation");
    attempt.current = request;
    setChecking(true);
    setQuoteChanged(false);
    try {
      const current = await quoteQuery.refetch({ cancelRefetch: false });
      if (attempt.current !== request || !current.isSuccess || current.fetchStatus !== "idle") return;
      if (!sameCancellationQuote(shown, current.data)) {
        setQuoteChanged(true);
        return;
      }
    } finally {
      if (attempt.current === request) {
        attempt.current = null;
        setChecking(false);
      }
    }
    mutation.mutate(values.reason, {
      onSuccess: () => {
        form.reset();
        onClose();
      },
    });
  }

  function close() {
    if (checking || mutation.isPending) return;
    setQuoteChanged(false);
    mutation.reset();
    form.reset();
    onClose();
  }

  const quote = quoteQuery.data;
  // The server may refuse at either step: the quote (window already closed
  // when the dialog opens — as a 409 or as tier `closed`) or the cancel
  // itself (closed in the meantime).
  const windowClosed =
    quote?.tier === "closed" ||
    (mutation.isError &&
      isApiErrorCode(
        mutation.error,
        API_ERROR_CODES.CANCELLATION_WINDOW_CLOSED,
      )) ||
    (quoteQuery.isError &&
      isApiErrorCode(
        quoteQuery.error,
        API_ERROR_CODES.CANCELLATION_WINDOW_CLOSED,
      ));

  return (
    <Dialog
      open={open}
      onClose={close}
      title={tr("Cancel this booking?")}
      description={`${booking.car.make} ${booking.car.model} ${booking.car.year} · ${booking.agency.name}`}
    >
      {windowClosed ? (
        <div className="space-y-4">
          <div
            className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
            role="alert"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {tr("This booking can no longer be cancelled online — the rental has started or is about to. Please contact")}{" "}{booking.agency.name}{" "}
              {tr("through the booking chat; the agency or our support team can cancel it for you.")}
            </span>
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="outline" onClick={close}>
              {tr("Close")}
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit(submit)}
          noValidate
        >
          {/* Refund preview — the server's numbers, verbatim. */}
          <div className="rounded-[var(--radius-sm)] border border-border bg-muted/60 p-4">
            {quoteQuery.isLoading ? (
              <div className="space-y-2" aria-busy="true">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ) : quoteQuery.isError ? (
              <div className="space-y-2">
                <p className="text-sm text-red-700">
                  {tr("We could not calculate your refund right now.")}{" "}
                  {getErrorMessage(quoteQuery.error, "")}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => quoteQuery.refetch()}
                >
                  {tr("Try again")}
                </Button>
              </div>
            ) : quote ? (
              <dl className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{tr(quote.tier === "free" ? "Refund or hold release" : "You will be refunded")}</dt>
                  <dd className="text-lg font-semibold text-foreground">
                    {formatMoneyCents(quote.refundCents, quote.currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">
                    {tr("Retained amount")}
                  </dt>
                  <dd
                    className={
                      quote.retainedCents > 0
                        ? "font-medium text-red-700"
                        : "font-medium text-foreground"
                    }
                  >
                    {formatMoneyCents(quote.retainedCents, quote.currency)}
                  </dd>
                </div>
                <p className="pt-1 text-xs text-muted-foreground">
                  {tierExplanation(quote, tr)}{" "}
                  {quote.retainedCents > 0
                    ? tr("The late cancellation fee is based on the booking total. Any refund goes back to your original card.")
                    : tr("If the payment is still on hold, your bank will release the hold. If you were charged, the refund goes back to your original card.")}
                </p>
              </dl>
            ) : null}
          </div>

          {quoteChanged && quoteQuery.isSuccess ? (
            <p role="alert" className="text-sm font-semibold text-amber-800">
              {tr("The refund changed. Review the new amounts before confirming again.")}
            </p>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">{tr("Reason")}</Label>
            <Textarea
              id="cancel-reason"
              placeholder={tr("Let the agency know why you are cancelling.")}
              maxLength={BOOKING_REASON_MAX}
              autoFocus
              {...form.register("reason")}
            />
            {form.formState.errors.reason ? (
              <p className="text-sm text-red-600">
                {tr(form.formState.errors.reason.message)}
              </p>
            ) : null}
          </div>

          {mutation.isError ? (
            <p className="text-sm text-red-600" role="alert">
              {tr(getErrorMessage(
                mutation.error,
                "Could not cancel the booking. Please try again.",
              ))}
            </p>
          ) : null}

          <p className="text-xs text-muted-foreground">
            {tr("Full policy in the")}{" "}
            <Link
              href="/legal/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2"
            >
              {tr("Terms of Service")}
            </Link>
            .
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={close}
              disabled={checking || mutation.isPending}
            >
              {tr("Keep booking")}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={checking || mutation.isPending || !quoteQuery.isSuccess || quoteQuery.fetchStatus !== "idle" || !quote}
            >
              {checking ? tr("Checking the refund…") : mutation.isPending ? tr("Cancelling…") : tr("Confirm cancellation")}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
