"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import Link from "next/link";

import {
  useAcceptRequest,
  useCancelActiveBooking,
  useCancelAgencyBooking,
  useRejectRequest,
} from "@/modules/agency/hooks/agency.hook";
import { useCancellationCover } from "@/modules/agency/hooks/agency.hook";
import { usePermission } from "@/modules/agency/hooks/agency.hook";
import type { Booking } from "@/shared/types/domain";
import { API_ERROR_CODES, isApiErrorCode } from "@/shared/api/errors";
import { ReasonDialog } from "@/shared/components/reason-dialog";
import {
  CancellationCoverNotice,
  cancelButtonLabel,
} from "@/modules/agency/components/cancellation-cover-notice";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
type LifecycleAction = "accept" | "reject";

/** Backend `RejectBookingDto` / `CancelBookingDto`: reason 2..160. */
const REASON_MIN = 2;
const REASON_MAX = 160;

/**
 * Agency-side booking lifecycle actions:
 *
 *  - requested: Accept / Reject (reject asks for a reason)
 *  - accepted:  "Cancel booking" (reason required; customer refunded 100%)
 *  - active:    "Cancel booking" (mid-rental; reason required; full refund)
 *
 * Pickup, return and settlement are no longer one-click buttons: the
 * check-in / check-out inspections (ADR-0011) move the booking and the
 * settlement card (ADR-0012) closes it, both on the booking detail. From
 * the inbox (`surface="inbox"`) those states link to the detail instead.
 *
 * Requires `bookings:handle` (renders nothing without it — the backend
 * enforces it anyway). Every success invalidates the whole agency cache
 * (inbox, calendar, wallet) plus the booking detail.
 */
export function BookingLifecycleActions({
  booking,
  surface = "detail",
}: {
  booking: Booking;
  surface?: "inbox" | "detail";
}) {
  const tr = useTranslate();
  const { can } = usePermission();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);

  /*
   * ONLY FOR A BOOKING THAT WAS ACCEPTED, and only while the dialog is open.
   *
   * A cover is charged for walking away from a booking the agency had
   * already taken. A mid-rental cancellation is not charged one — part of
   * the rental was delivered, and that refund is a different calculation
   * that does not exist yet — so quoting there would show a figure nobody
   * is ever billed.
   *
   * Asked here rather than inside the panel because the confirm button
   * needs the same number.
   */
  const coverQuery = useCancellationCover(
    booking.id,
    cancelOpen && booking.state === "accepted",
  );
  const cover = booking.state === "accepted" ? coverQuery.data : undefined;

  // Each hook refreshes the inbox and the booking; closing the reject form
  // is this panel's business.
  const accept = useAcceptRequest(booking.id);
  const reject = useRejectRequest(booking.id);
  const cancel = useCancelAgencyBooking(booking.id);
  const cancelActive = useCancelActiveBooking(booking.id);

  const clearRejectForm = {
    onSuccess: () => {
      setRejecting(false);
      setReason("");
    },
  };
  const mutation = {
    isPending: accept.isPending || reject.isPending,
    isError: accept.isError || reject.isError,
    error: accept.isError ? accept.error : reject.error,
    mutate: (action: LifecycleAction) =>
      action === "accept"
        ? accept.mutate(undefined, clearRejectForm)
        : reject.mutate(reason.trim() || "declined", clearRejectForm),
  };

  if (!can("bookings:handle")) return null;

  const busy = mutation.isPending;
  const detailHref = `/agency/requests/${booking.id}`;

  // The reject reason is optional (empty trims to the "declined" default), but
  // a typed reason must clear the backend's 2..160 rule. Block submit on a
  // too-short reason client-side — like the cancel ReasonDialog does — instead
  // of letting a single character come back as a raw 400.
  const trimmedReason = reason.trim();
  const reasonValid =
    trimmedReason.length === 0 || trimmedReason.length >= REASON_MIN;

  const cancelButton = (
    <Button
      variant="outline"
      size="sm"
      disabled={busy}
      className="text-destructive hover:text-destructive"
      onClick={() => setCancelOpen(true)}
    >
      {tr("Cancel booking")}
    </Button>
  );

  const detailLink = (label: string) => (
    <Link href={detailHref} className={buttonVariants({ size: "sm" })}>
      {tr(label)}
    </Link>
  );

  let actions: React.ReactNode = null;

  switch (booking.state) {
    case "requested":
      actions = rejecting ? (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <Label htmlFor={`reason-${booking.id}`}>{tr("Reason for rejection")}</Label>
          <Input
            id={`reason-${booking.id}`}
            placeholder={tr("e.g. Car unavailable for these dates")}
            maxLength={REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              variant="destructive"
              size="sm"
              disabled={busy || !reasonValid}
              onClick={() => mutation.mutate("reject")}
            >
              {busy ? tr("Rejecting…") : tr("Confirm reject")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setRejecting(false)}
            >
              {tr("Cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => mutation.mutate("accept")}>
            {busy ? tr("Accepting…") : tr("Accept")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => setRejecting(true)}
          >
            {tr("Reject")}
          </Button>
        </div>
      );
      break;
    case "accepted":
      actions = (
        <div className="flex flex-wrap items-start gap-2">
          {surface === "inbox" ? detailLink("Open check-in") : null}
          {cancelButton}
        </div>
      );
      break;
    case "active":
      actions = (
        <div className="flex flex-wrap items-start gap-2">
          {surface === "inbox" ? detailLink("Open check-out") : null}
          {cancelButton}
        </div>
      );
      break;
    case "returned":
      if (surface !== "inbox") return null;
      actions = detailLink("Review settlement");
      break;
    default:
      // Terminal states (settled/rejected/expired/cancelled): nothing to do.
      return null;
  }

  return (
    <div className="space-y-2">
      {actions}
      {mutation.error ? (
        <p className="text-sm text-destructive">
          {isApiErrorCode(mutation.error, API_ERROR_CODES.PERIOD_ALREADY_STARTED)
            ? tr("The rental start date has already passed — this request can no longer be accepted.")
            : mutation.error.message}
        </p>
      ) : null}

      <ReasonDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={
          booking.state === "active"
            ? tr("Cancel this rental now?")
            : tr("Cancel this booking?")
        }
        description={tr("The customer will be refunded in full. This cannot be undone.")}
        notice={
          booking.state === "accepted" ? (
            <CancellationCoverNotice
              cover={cover}
              isLoading={coverQuery.isLoading}
              isError={coverQuery.isError}
            />
          ) : undefined
        }
        field={{
          label: tr("Reason"),
          placeholder:
            booking.state === "active"
              ? tr("e.g. Car returned early after a breakdown")
              : tr("e.g. The car needs unexpected repairs"),
          hint: tr("Shown to the customer with the cancellation notice."),
          minLength: REASON_MIN,
          maxLength: REASON_MAX,
        }}
        confirmLabel={cancelButtonLabel(cover)}
        destructive
        onConfirm={async (value) => {
          const text = value ?? "";
          // `mutateAsync` so the dialog can await the outcome and keep itself
          // open on failure; each hook owns the refresh.
          await (booking.state === "active"
            ? cancelActive.mutateAsync(text)
            : cancel.mutateAsync(text));
        }}
      />
    </div>
  );
}
