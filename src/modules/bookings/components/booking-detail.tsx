"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import { getErrorMessage } from "@/shared/api/errors";
import { CheckCircle2, Clock, KeyRound, MapPin, Phone, XCircle } from "lucide-react";
import {
  useBookingDetail,
  useInvalidateBooking,
} from "@/modules/bookings/hooks/bookings.hook";
import { AgreementCard } from "@/modules/bookings/components/agreement-card";
import { ChatPanel } from "@/modules/bookings/components/chat-panel";
import { CancelBookingDialog } from "@/modules/bookings/components/cancel-booking-dialog";
import { ClaimResponseCard } from "@/modules/bookings/components/claim-response-card";
import { ReportProblemNotice } from "@/modules/bookings/components/report-problem-notice";
import { AgencyModerationActions } from "@/modules/moderation/components/moderation-actions";
import { DepositBanner } from "@/modules/bookings/components/deposit-banner";
import { InspectionsSection } from "@/modules/bookings/components/inspections-section";
import { SettlementCard } from "@/modules/bookings/components/settlement-card";
import {
  PricingCard,
  StateTimeline
} from "@/modules/bookings/components/booking-summary";
import { useRequestPayment } from "@/modules/bookings/hooks/request-payment.hook";
import { showsReportProblemNotice } from "@/modules/bookings/helpers/support-report.helper";
import {
  useCreateReview,
  useReviewForBooking
} from "@/modules/agencies/hooks/agencies.hook";
import { useLegalCurrent } from "@/modules/legal/hooks/legal.hook";
import {
  BOOKING_TERMINAL_STATES,
  type Booking,
  type BookingDetail as BookingDetailData,
  type BookingState
} from "@/shared/types/domain";
import { BookingStateBadge } from "@/shared/components/booking-state-badge";
import { StarPicker, StarRating } from "@/shared/components/star-rating";
import { formatDateTime, formatIsoDate } from "@/shared/utils/dates";
import { closedBookingReason } from "@/shared/utils/booking-reasons";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/shared/components/ui/card";
import { Textarea } from "@/shared/components/ui/textarea";

export function BookingDetail({ bookingId }: { bookingId: string }) {
  const tr = useTranslate();
  const query = useBookingDetail(bookingId);

  if (query.isPending) return <LoadingState label={tr("Loading booking…")} />;
  if (query.isError) {
    return (
      <ErrorState
        title={tr("Could not load this booking")}
        message={query.error.message}
        onRetry={() => query.refetch()}
      />
    );
  }

  const booking = query.data;
  const isTerminal = BOOKING_TERMINAL_STATES.includes(booking.state);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              {booking.car.make} {booking.car.model} {booking.car.year}
            </h2>
            <p className="text-sm text-muted-foreground">
              {formatIsoDate(booking.period.start, tr.language)} →{" "}
              {formatIsoDate(booking.period.end, tr.language)} ·{" "}
              {booking.pickup.type === "delivery"
                ? booking.pickup.deliveryAddress
                  ? tr("Door-to-door delivery")
                  : tr("Delivery: {0}", booking.pickup.deliveryZoneName ?? "zone")
                : tr("Branch pickup")}
            </p>
            <p className="text-sm text-muted-foreground">{booking.agency.name}</p>
          </div>
          <BookingStateBadge state={booking.state} />
        </div>

        <PaymentNotice booking={booking} />

        {/* Responding to a claim has a server-defined deadline. Keep the form
            above long inspection/media records, including on closed bookings. */}
        <ClaimResponseCard booking={booking} />

        {isTerminal ? (
          <ClosedBookingNotice booking={booking} />
        ) : (
          <>
            <RequestWindowNotice booking={booking} />
            <StateTimeline booking={booking} />
          </>
        )}

        {/* Action-first ordering: what needs the customer NOW (deposit
            verification, inspection confirmation, claim response) sits
            above the reference cards. */}
        <DepositBanner booking={booking} />

        <HandoverCodeCard booking={booking} />

        <InspectionsSection booking={booking} />

        <SettlementCard booking={booking} />

        <PickupCard booking={booking} />

        <PricingCard booking={booking} viewer="renter" />

        <AgreementCard booking={booking} />

        <ReviewSection booking={booking} />

        <CancelSection booking={booking} />

        {/*
          DELIBERATELY BELOW CancelSection, and worded to be unmistakable from
          `<ReportProblemNotice/>` above it. That one is the mailto for a car
          that was never handed over, and it ends in support cancelling the
          booking with a FULL REFUND. This one goes to moderation and moves no
          money at all. A customer standing in a car park must not read these
          two as the same door.

          It is also the accessible counterpart to the chat's press-and-hold:
          anyone who cannot perform that gesture reports the host from here.

          THE POINTER IS CONDITIONAL. The sentence sending the customer to
          "Report a problem" is printed only while that notice is genuinely
          above — `showsReportProblemNotice` is the same predicate that
          renders it. On every other booking (completed, cancelled, active, or
          accepted before the pickup day) there is no such button, and an
          instruction to press one that does not exist is the worst possible
          copy in exactly the case it was written for.
        */}
        <AgencyModerationActions
          agencyId={booking.agency.id}
          agencyName={booking.agency.name}
          title={tr("Report or block this agency")}
          description={
            <>
              {tr("For behaviour our team should see — anything said in the chat included. This goes to moderation only:")}{" "}
              <span className="font-medium text-foreground">
                {tr("it does not cancel this booking and does not refund anything")}
              </span>
              .
              {showsReportProblemNotice(booking)
                ? " " + tr("If nobody turned up to hand over the car, use “Report a problem” above instead — that is the route to a full refund.")
                : null}
            </>
          }
        />
      </div>

      <ChatPanel booking={booking} />
    </div>
  );
}

/**
 * While the request is open: the agency's response window. Unanswered
 * requests expire automatically and the card hold is released — the
 * customer should know nothing is stuck.
 */
function RequestWindowNotice({ booking }: { booking: Booking }) {
  const tr = useTranslate();
  if (booking.state !== "requested") return null;
  return (
    <div
      className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-border bg-muted/60 p-4 text-sm text-muted-foreground"
      role="status"
    >
      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
      <span>
        <span className="font-medium text-foreground">
          {tr("Waiting for")}{" "}{booking.agency.name}{" "}{tr("to respond.")}
        </span>{" "}
        {tr("The agency has 24 hours from your request to accept or decline. If they do not answer in time (or the pickup date passes first), the request expires automatically and the hold on your card is released. You can cancel meanwhile — you will see the exact refund before confirming.")}
      </span>
    </div>
  );
}

/**
 * Honest terminal-state banner (rejected / expired / cancelled) with the
 * stored reason. Machine reasons are mapped to copy; free text is shown as
 * written by the agency, an admin or the customer.
 */
function ClosedBookingNotice({ booking }: { booking: Booking }) {
  const tr = useTranslate();
  const reason = closedBookingReason(booking);
  const title =
    booking.state === "rejected"
      ? tr("{0} declined this request", booking.agency.name)
      : booking.state === "expired"
        ? tr("This request expired")
        : tr("This booking was cancelled");
  const body =
    booking.state === "rejected"
      ? tr("The hold on your card was released — you have not been charged. You can request another car for the same dates.")
      : booking.state === "expired"
        ? tr("It was not accepted before the deadline, so it closed automatically and the hold on your card was released. Nothing was charged.")
        : tr("Any refund follows the cancellation policy in effect at the time and goes back to the original card within a few business days; a released hold never shows as a charge. The settlement card below shows the exact figures.");

  return (
    <div
      className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-4"
      role="status"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-red-800">
        <XCircle className="h-4 w-4" />
        {title}
      </p>
      {reason ? (
        <p className="mt-1 text-sm text-red-800">
          <span className="font-medium">{tr("Reason:")}{" "}</span>
          {reason}
        </p>
      ) : null}
      <p className="mt-1 text-sm text-red-700">{body}</p>
    </div>
  );
}

const DAY_LABELS: Record<string, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun"
};
const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/**
 * THE HAND-OVER CODE — six digits only this renter can see.
 *
 * They read it out when the car changes hands, and the agency types it in.
 * Until that happens the booking cannot go active, so the code is what
 * proves the person collecting the car is the person who booked it.
 *
 * Shown from the moment the booking exists, not only once it is accepted:
 * a renter opening the app at the counter should find it immediately, and
 * a code they have already seen is not a secret worth re-hiding.
 *
 * It disappears once confirmed. A code that has done its job and stays on
 * screen invites someone to read it out a second time, for something else.
 */
function HandoverCodeCard({ booking }: { booking: BookingDetailData }) {
  const tr = useTranslate();
  const { handover } = booking;
  if (!handover.codeRequired) return null;
  if (!CODE_RELEVANT_STATES.includes(booking.state)) return null;

  if (handover.confirmedAt) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-4">
          <CheckCircle2 className="size-5 shrink-0 text-primary" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {tr("Hand-over confirmed on")}{" "}{formatDateTime(handover.confirmedAt, tr.language)}.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="size-4 text-primary" aria-hidden />
          {tr("Your hand-over code")}
        </CardTitle>
        <CardDescription>
          {tr("Give these six digits to the agency when you collect the car. Do not share them before you have the keys — they confirm the hand-over.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="font-mono text-4xl font-bold tracking-[0.2em] tabular-nums text-primary">
          {handover.code ?? "——————"}
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * States where the code still means something: before the car is handed
 * over. Past `active` it has been used, and on a dead booking it never will
 * be.
 */
const CODE_RELEVANT_STATES: BookingState[] = ["requested", "accepted"];

/**
 * "Your pickup" — where and how the customer gets the car. Branch address,
 * phone and hours are emitted by the API only once the booking is paid
 * (accepted onwards) AND it's a branch pickup; before that we say so.
 */
function PickupCard({ booking }: { booking: Booking }) {
  const tr = useTranslate();
  const p = booking.pickup;
  const hours = p.branchHours
    ? Object.entries(p.branchHours).sort(
        ([a], [b]) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b),
      )
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MapPin className="h-4 w-4" />
          {tr("Your pickup")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {p.type === "delivery" ? (
          <>
            <p className="font-medium text-foreground">
              {p.deliveryAddress
                ? tr("Door-to-door delivery")
                : tr("Delivery to {0}", p.deliveryZoneName ?? "your zone")}
            </p>
            {p.deliveryAddress ? (
              <p className="text-muted-foreground">
                {p.deliveryAddress}
                {p.deliveryReference ? ` (${p.deliveryReference})` : ""}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {booking.agency.name}{" "}{tr("brings the car to you; coordinate the exact time in the chat.")}
            </p>
          </>
        ) : (
          <>
            <p className="font-medium text-foreground">
              {booking.branch.name} · {booking.agency.name}
            </p>
            {p.branchAddress ? (
              <p className="text-muted-foreground">{p.branchAddress}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {tr("The exact address, phone and opening hours are shared once the agency accepts your request.")}
              </p>
            )}
            {p.branchPhone ? (
              <p>
                <a
                  href={`tel:${p.branchPhone.replace(/\s+/g, "")}`}
                  className="inline-flex items-center gap-1.5 text-primary underline-offset-2 hover:underline"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {p.branchPhone}
                </a>
              </p>
            ) : null}
            {hours.length > 0 ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                {hours.map(([day, range]) => (
                  <div key={day} className="contents">
                    <dt className="font-medium text-foreground">
                      {tr(DAY_LABELS[day] ?? day)}
                    </dt>
                    <dd>{range}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Payment-status surface for the OWNING CUSTOMER — `booking.payment` is
 * present only for them (`GET /bookings/:id`, wire `BookingDetailDto`).
 *
 *  - `requires_action` on a live request → prominent banner that RESUMES the
 *    pending 3DS challenge (page was reloaded / closed mid-challenge) via the
 *    SAME state machine the car-page request flow uses
 *    (`use-request-payment`): Stripe next-action → "Verifying…" poll →
 *    refetch on success.
 *  - `failed` → honest terminal notice: no hold exists, nothing was charged,
 *    the backend auto-rejects the request.
 * Anything else (authorized/captured/…) needs no banner — the state
 * timeline already tells the story.
 */
function PaymentNotice({ booking }: { booking: BookingDetailData }) {
  const tr = useTranslate();
  // Fresh detail (payment flips to authorized, the secret is gone) + fresh
  // lists — the request is now actionable by the agency.
  const resume = useRequestPayment({
    onAuthorized: useInvalidateBooking(booking.id),
  });

  const payment = booking.payment;
  if (!payment) return null;

  if (payment.status === "failed") {
    // Relevant while the request is dying/dead from the failed authorize;
    // later terminal states speak for themselves.
    if (booking.state !== "requested" && booking.state !== "rejected") {
      return null;
    }
    return (
      <div
        className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-4"
        role="status"
      >
        <p className="text-sm font-semibold text-red-700">{tr("Payment failed")}</p>
        <p className="mt-1 text-sm text-red-700">
          {tr("Your card could not be authorized, so this request cannot proceed and is closed automatically. You have not been charged — any temporary hold is released. You can request the car again with a different card.")}
        </p>
      </div>
    );
  }

  // The resume window: a pending 3DS challenge on a still-open request.
  if (payment.status !== "requires_action" || booking.state !== "requested") {
    return null;
  }

  if (resume.phase.step === "failed") {
    return (
      <div
        className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-4"
        role="status"
      >
        <p className="text-sm font-semibold text-red-700">
          {tr("Payment verification failed")}
        </p>
        <p className="mt-1 text-sm text-red-700">{resume.phase.message}</p>
      </div>
    );
  }

  if (resume.phase.step === "challenge" || resume.phase.step === "verifying") {
    return (
      <div
        className="rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-4"
        role="status"
      >
        <p className="text-sm font-semibold text-amber-900">
          {resume.phase.step === "challenge"
            ? tr("Bank verification in progress")
            : tr("Verifying your payment…")}
        </p>
        <p className="mt-1 text-sm text-amber-800">
          {resume.phase.step === "challenge"
            ? tr("Complete the verification step in your bank's window. Keep this page open.")
            : tr("Verification passed — confirming the payment hold with the bank. This takes a few seconds.")}
        </p>
      </div>
    );
  }

  if (resume.phase.step === "authorized") {
    return (
      <div
        className="rounded-[var(--radius-sm)] border border-emerald-200 bg-emerald-50 p-4"
        role="status"
      >
        <p className="text-sm font-semibold text-emerald-700">
          {tr("Payment verified — your request is now with the agency.")}
        </p>
      </div>
    );
  }

  // idle → the resume entry point.
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-amber-900">
          {tr("Payment verification pending — complete it now")}
        </p>
        <p className="mt-1 text-sm text-amber-800">
          {tr("Your bank requires a quick verification step before your booking request can proceed. The agency cannot accept it until this is done. You have not been charged yet.")}
        </p>
      </div>
      <Button
        size="sm"
        onClick={() =>
          resume.start({
            id: booking.id,
            payment: {
              status: "requires_action",
              clientSecret: payment.clientSecret
            }
          })
        }
      >
        {tr("Complete verification")}
      </Button>
    </div>
  );
}

/**
 * Rate-your-rental card. Shown only once a booking has actually completed
 * (returned or settled) — the same gate the backend enforces. If the customer
 * already left a review, it renders read-only; otherwise a star picker + note.
 */
function ReviewSection({ booking }: { booking: Booking }) {
  const tr = useTranslate();
  const completed = booking.state === "returned" || booking.state === "settled";

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  const reviewQuery = useReviewForBooking(booking.id, completed);

  // The hook refreshes the agency's storefront aggregate and this booking's
  // own review row.
  const createReview = useCreateReview();
  const submitReview = () =>
    createReview.mutate({
      bookingId: booking.id,
      rating,
      comment: comment.trim() || undefined,
    });

  if (!completed) return null;

  const existing = reviewQuery.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{tr("Your review")}</CardTitle>
      </CardHeader>
      <CardContent>
        {reviewQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">{tr("Loading…")}</p>
        ) : existing ? (
          <div className="space-y-2">
            <StarRating rating={existing.rating} showValue={false} />
            {existing.comment ? (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {existing.comment}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {tr("Thanks for rating")}{" "}{booking.agency.name}.
            </p>
          </div>
        ) : reviewQuery.isError ? (
          <ErrorState
            title={tr("Could not load your review")}
            message={getErrorMessage(reviewQuery.error, "Please try again before submitting a review.")}
            onRetry={() => reviewQuery.refetch()}
          />
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (rating >= 1) submitReview();
            }}
          >
            <p className="text-sm text-muted-foreground">
              {tr("How was your rental with")}{" "}{booking.agency.name}?
            </p>
            <StarPicker value={rating} onChange={setRating} />
            <Textarea
              placeholder={tr("Share a few words about your experience (optional).")}
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <div className="flex items-center gap-3">
              <Button
                type="submit"
                size="sm"
                disabled={rating < 1 || createReview.isPending}
              >
                {createReview.isPending ? tr("Submitting…") : tr("Submit review")}
              </Button>
              {rating < 1 ? (
                <span className="text-xs text-muted-foreground">
                  {tr("Pick a rating to submit.")}
                </span>
              ) : null}
            </div>
            {createReview.isError ? (
              <p className="text-sm text-red-600">{createReview.error.message}</p>
            ) : null}
          </form>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Cancellation entry point:
 *  - `requested` / `accepted` → "Cancel booking" opens the quote dialog
 *    (server refund preview + reason + confirm). The one-line hint uses the
 *    server's own `cancellationQuote` (tier + free-until instant) when the
 *    detail carries it. Exact amounts are fetched in the dialog.
 *  - a `closed` tier → no self-service cancel (the host is on site).
 *  - `active` → no self-service cancel; explain early return (recorded by
 *    the agency) with the policy figures from the API.
 *
 * Once the pickup day arrives on an `accepted` booking, the cancel row is
 * preceded by `<ReportProblemNotice/>`: from here on, pressing Cancel is the
 * customer paying the late-cancellation retention for an agency that may
 * simply not have turned up, and support is the only route to the full
 * refund the Terms already promise them.
 */
function CancelSection({ booking }: { booking: BookingDetailData }) {
  const tr = useTranslate();
  const [open, setOpen] = useState(false);
  const legal = useLegalCurrent();
  const policy = legal.data?.cancellationPolicy;
  const quote = booking.cancellationQuote;

  if (booking.state === "active") {
    return (
      <div className="rounded-lg border border-border p-4 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{tr("Returning early?")}</span>{" "}
        {tr("Hand the car back to")}{" "}{booking.agency.name}{" "}{tr("and they will record the return.")}{" "}
        {policy
          ? policy.earlyReturnPenaltyDays === 0
            ? tr("For early returns recorded by the agency, all unused full days are refunded.")
            : tr("Unused full days are refunded minus a penalty of {0}.", tr(policy.earlyReturnPenaltyDays === 1 ? "{0} day" : "{0} days", policy.earlyReturnPenaltyDays))
          : tr("Unused full days are refunded minus the early-return penalty in our cancellation policy.")}
      </div>
    );
  }

  const cancellable =
    booking.state === "requested" || booking.state === "accepted";
  if (!cancellable) return null;

  if (quote?.tier === "closed") {
    return (
      <div className="rounded-lg border border-border p-4 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">
          {tr("Online cancellation has closed")}
        </span>{" "}
        {tr("— the pickup day is here. To cancel, contact")}{" "}{booking.agency.name}{" "}
        {tr("through the booking chat; the host or our support team can do it for you.")}
      </div>
    );
  }

  const hint =
    quote?.tier === "free" && quote.freeUntil
      ? " " + tr("Free cancellation until {0}.", formatDateTime(quote.freeUntil, tr.language))
      : quote?.tier === "late"
        ? " " + tr("The late cancellation fee is based on the booking total. Any refund goes back to your original card.")
        : "";

  return (
    <div className="space-y-3">
      {showsReportProblemNotice(booking) ? (
        <ReportProblemNotice booking={booking} />
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
        <p className="text-sm text-muted-foreground">
          {tr("Need to cancel? You will see the exact refund before confirming.")}
          {hint}
        </p>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => setOpen(true)}
        >
          {tr("Cancel booking")}
        </Button>
        <CancelBookingDialog
          booking={booking}
          open={open}
          onClose={() => setOpen(false)}
        />
      </div>
    </div>
  );
}
