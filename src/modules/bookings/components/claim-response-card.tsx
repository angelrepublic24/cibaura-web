"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock, Gavel } from "lucide-react";
import {
  useBookingInspections,
  useRespondClaim,
} from "@/modules/bookings/hooks/bookings.hook";
import { claimStatusMeta } from "@/modules/bookings/helpers/bookings.helper";
import { CLAIM_NOTE_MAX, respondClaimSchema } from "@/modules/bookings/schema/bookings.schema";
import type { RespondClaimFormValues } from "@/modules/bookings/types/bookings.types";
import { InspectionMediaGrid } from "@/modules/bookings/components/inspection-media-viewer";
import {
  API_ERROR_CODES,
  getApiErrorCode,
  getErrorMessage,
} from "@/shared/api/errors";
import type { BookingDetail, ClaimDto } from "@/shared/types/domain";
import { useNow } from "@/shared/hooks/use-now";
import { formatMoneyCents } from "@/shared/utils/money";
import { formatDateTime, formatRemaining } from "@/shared/utils/dates";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Copy for the respond-time codes (spec §0.2); anything else → server message. */
function describeRespondError(error: unknown): string {
  switch (getApiErrorCode(error)) {
    case API_ERROR_CODES.CLAIM_NOT_OPEN:
      return "This claim is no longer open for a response. Refreshing…";
    case API_ERROR_CODES.CLAIM_RESPONSE_WINDOW_CLOSED:
      return "The response window has closed, so the claim went to admin review. You will be notified of the decision.";
    default:
      return getErrorMessage(
        error,
        "Your response could not be saved. Please try again.",
      );
  }
}

/**
 * Damage claim filed by the host after check-out (ADR-0013). While `open`
 * the customer has until `respondBy` to accept (the claim is approved at
 * the requested amount capped at the held deposit and captured) or reject
 * (an admin decides). Decided claims show the outcome verbatim. Evidence
 * media are the inspection files the host attached, shown through the
 * same signed-URL viewer as the inspections.
 */
export function ClaimResponseCard({ booking }: { booking: BookingDetail }) {
  const tr = useTranslate();
  const claim = booking.claim;
  const inspections = useBookingInspections(booking.id, !!claim);

  if (!claim) return null;

  const meta = claimStatusMeta(claim.status);
  const currency = claim.currency ?? booking.pricing.currency;
  const evidence = (inspections.data ?? [])
    .flatMap((i) => i.media)
    .filter((m) => claim.evidenceMediaIds.includes(m.id));

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Gavel className="h-4 w-4" />
            {tr("Damage claim ·")}{" "}{formatMoneyCents(claim.requestedCents, currency)}
          </CardTitle>
          <Badge variant={meta.tone}>{tr(meta.label)}</Badge>
        </div>
        <CardDescription>
          {tr("Filed by")}{" "}{booking.agency.name}{" "}{tr("on")}{" "}{formatDateTime(claim.createdAt, tr.language)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {tr("What the host reported")}
          </p>
          <p className="mt-1 whitespace-pre-line rounded-[var(--radius-sm)] bg-muted/60 p-3 leading-relaxed text-foreground">
            {claim.description}
          </p>
        </div>

        {claim.evidenceMediaIds.length > 0 ? (
          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
              {tr("Evidence (")}{claim.evidenceMediaIds.length})
            </p>
            {inspections.isLoading ? (
              <p className="text-muted-foreground">{tr("Loading evidence…")}</p>
            ) : inspections.isError ? (
              <div className="space-y-2">
                <p className="text-red-700">
                  {getErrorMessage(inspections.error, "Could not load the evidence.")}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => inspections.refetch()}
                >
                  {tr("Try again")}
                </Button>
              </div>
            ) : (
              <InspectionMediaGrid
                media={evidence}
                emptyLabel={tr("The referenced files are not available right now.")}
              />
            )}
          </div>
        ) : null}

        <ClaimAmounts booking={booking} claim={claim} />

        {claim.status === "open" ? (
          <RespondForm booking={booking} claim={claim} />
        ) : (
          <ClaimOutcome booking={booking} claim={claim} />
        )}
      </CardContent>
    </Card>
  );
}

/** The server's figures for this claim, verbatim. */
function ClaimAmounts({
  booking,
  claim,
}: {
  booking: BookingDetail;
  claim: ClaimDto;
}) {
  const tr = useTranslate();
  const currency = claim.currency ?? booking.pricing.currency;
  const deposit = booking.deposit;
  return (
    <dl className="space-y-1.5 rounded-[var(--radius-sm)] border border-border p-3">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">{tr("Requested by the host")}</dt>
        <dd className="font-medium text-foreground">
          {formatMoneyCents(claim.requestedCents, currency)}
        </dd>
      </div>
      {deposit && deposit.status !== "waived" && deposit.amountCents > 0 ? (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{tr("Booking deposit")}</dt>
          <dd className="font-medium text-foreground">
            {formatMoneyCents(deposit.amountCents, deposit.currency)}
          </dd>
        </div>
      ) : null}
      {claim.approvedCents !== null ? (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{tr("Approved")}</dt>
          <dd className="font-medium text-foreground">
            {formatMoneyCents(claim.approvedCents, currency)}
          </dd>
        </div>
      ) : null}
      {claim.capturedCents > 0 ? (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{tr("Captured from your deposit")}</dt>
          <dd className="font-medium text-red-700">
            {formatMoneyCents(claim.capturedCents, currency)}
          </dd>
        </div>
      ) : null}
      {claim.uncollectedCents > 0 ? (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{tr("Not collected")}</dt>
          <dd className="font-medium text-foreground">
            {formatMoneyCents(claim.uncollectedCents, currency)}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

function RespondForm({
  booking,
  claim,
}: {
  booking: BookingDetail;
  claim: ClaimDto;
}) {
  const tr = useTranslate();
  const now = useNow();
  const deadline = new Date(claim.respondBy).getTime();
  const remaining = Number.isNaN(deadline) ? null : deadline - now;
  const overdue = remaining !== null && remaining <= 0;

  const form = useForm<RespondClaimFormValues>({
    resolver: zodResolver(respondClaimSchema),
    defaultValues: { note: "" },
  });
  const response = form.watch("response");
  const deposit = booking.deposit;
  const noDeposit = !deposit || deposit.status === "waived" || deposit.amountCents <= 0;

  const respond = useRespondClaim(booking.id, claim.id);

  function submit(values: RespondClaimFormValues) {
    respond.mutate({
      accept: values.response === "accept",
      note: values.note || undefined,
    });
  }

  return (
    <form
      noValidate
      className="space-y-4 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-4"
      onSubmit={form.handleSubmit(submit)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-amber-900">
          {tr("Your response is needed")}
        </p>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
            overdue
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-amber-300 bg-white text-amber-900",
          )}
          title={tr("Respond by {0}", formatDateTime(claim.respondBy, tr.language))}
        >
          <Clock className="h-3 w-3" />
          {remaining === null
            ? tr("Respond by {0}", formatDateTime(claim.respondBy, tr.language))
            : overdue
              ? tr("Response window closed")
              : tr("{0} left to respond", formatRemaining(remaining))}
        </span>
      </div>
      <p className="text-sm text-amber-900">
        {tr("If you do not respond by")}{" "}{formatDateTime(claim.respondBy, tr.language)}{tr(", the claim goes to our team for a decision.")}
      </p>

      <fieldset className="space-y-2">
        <legend className="sr-only">{tr("Your response")}</legend>
        <label className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-border bg-white p-3 text-sm">
          <input
            type="radio"
            value="accept"
            className="mt-0.5 accent-primary"
            disabled={respond.isPending || overdue}
            {...form.register("response")}
          />
          <span>
            <span className="font-medium text-foreground">{tr("Accept the claim.")}</span>{" "}
            <span className="text-muted-foreground">
              {noDeposit
                ? tr("No deposit is held. Accepting this claim will not charge your card.")
                : tr("Accepting is final. Only funds still held on your card can be charged, up to the requested amount. If the hold has expired, there is no charge.")}
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-border bg-white p-3 text-sm">
          <input
            type="radio"
            value="reject"
            className="mt-0.5 accent-primary"
            disabled={respond.isPending || overdue}
            {...form.register("response")}
          />
          <span>
            <span className="font-medium text-foreground">{tr("Reject the claim.")}</span>{" "}
            <span className="text-muted-foreground">
              {tr("Our team reviews both inspection reports, your note and the evidence, then decides whether to approve an amount or reject the claim.")}
            </span>
          </span>
        </label>
        {form.formState.errors.response ? (
          <p className="text-sm text-destructive">
            {tr(form.formState.errors.response.message)}
          </p>
        ) : null}
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="claim-note">
          {response === "reject" ? tr("Why you disagree") : tr("Note (optional)")}
        </Label>
        <Textarea
          id="claim-note"
          placeholder={
            response === "reject"
              ? tr("Explain what you disagree with — this is what the admin reads.")
              : tr("Anything the host or our team should know.")
          }
          maxLength={CLAIM_NOTE_MAX}
          disabled={respond.isPending || overdue}
          aria-invalid={!!form.formState.errors.note}
          {...form.register("note")}
        />
        {form.formState.errors.note ? (
          <p className="text-sm text-destructive">
            {tr(form.formState.errors.note.message)}
          </p>
        ) : null}
      </div>

      {respond.isError ? (
        <p className="text-sm text-destructive" role="alert">
          {tr(describeRespondError(respond.error))}
        </p>
      ) : null}

      <Button
        type="submit"
        size="sm"
        variant={response === "accept" ? "default" : "destructive"}
        disabled={respond.isPending || overdue}
      >
        {respond.isPending
          ? tr("Sending…")
          : response === "accept"
            ? tr("Accept and close the claim")
            : tr("Send my response")}
      </Button>
    </form>
  );
}

function ClaimOutcome({
  booking,
  claim,
}: {
  booking: BookingDetail;
  claim: ClaimDto;
}) {
  const tr = useTranslate();
  const currency = claim.currency ?? booking.pricing.currency;
  let tone = "border-border bg-muted/60 text-muted-foreground";
  let body: string;

  switch (claim.status) {
    case "under_review":
      body = claim.customerResponse === "rejected"
        ? "You rejected the claim; our team is reviewing it and will decide. You will be notified."
        : "The response window closed without an answer, so our team is reviewing the claim. You will be notified of the decision.";
      tone = "border-amber-200 bg-amber-50 text-amber-900";
      break;
    case "approved":
      body = [
        tr("Approved for {0}.", formatMoneyCents(claim.approvedCents ?? claim.capturedCents, currency)),
        claim.capturedCents > 0
          ? tr("We collected {0} from your deposit and released any remaining hold.", formatMoneyCents(claim.capturedCents, currency))
          : tr("No money was collected from your card for this claim."),
      ].join(" ");
      tone = "border-red-200 bg-red-50 text-red-800";
      break;
    case "approved_uncollectible":
      body = tr("The claim was approved for {0}, but the deposit was no longer available. No payment was collected.", formatMoneyCents(claim.approvedCents ?? 0, currency));
      tone = "border-red-200 bg-red-50 text-red-800";
      break;
    case "rejected":
      body = tr("The claim was rejected. No money was collected.") + " " + tr("Any remaining hold will be released.");
      tone = "border-emerald-200 bg-emerald-50 text-emerald-800";
      break;
    case "withdrawn":
      body = tr("The host withdrew the claim. No money was collected.") + " " + tr("Any remaining hold will be released.");
      tone = "border-emerald-200 bg-emerald-50 text-emerald-800";
      break;
    default:
      body = tr("Claim status:") + " " + claim.status;
  }

  return (
    <div className={cn("space-y-1 rounded-[var(--radius-sm)] border p-3 text-sm", tone)}>
      <p>{tr(body)}</p>
      {claim.decidedAt ? <p className="text-xs">{formatDateTime(claim.decidedAt, tr.language)}</p> : null}
      {claim.customerNote ? (
        <p className="text-xs">{tr("Your note: “")}{claim.customerNote}”</p>
      ) : null}
      {claim.decisionNote ? (
        <p className="text-xs">{tr("Decision note: “")}{claim.decisionNote}”</p>
      ) : null}
    </div>
  );
}
