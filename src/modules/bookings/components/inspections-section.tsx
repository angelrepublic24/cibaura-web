"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, ClipboardCheck } from "lucide-react";
import {
  useBookingInspections,
  useConfirmInspection,
  useDisputeInspection,
} from "@/modules/bookings/hooks/bookings.hook";
import { inspectionStatusMeta } from "@/modules/bookings/helpers/bookings.helper";
import {
  fuelLevelText,
  inspectionTypeLabel,
} from "@/shared/utils/lifecycle-labels";
import { INSPECTION_DISPUTE_NOTE_MAX, disputeInspectionSchema } from "@/modules/bookings/schema/bookings.schema";
import type { DisputeInspectionFormValues } from "@/modules/bookings/types/bookings.types";
import { InspectionMediaGrid } from "@/modules/bookings/components/inspection-media-viewer";
import {
  API_ERROR_CODES,
  getErrorMessage,
  isApiErrorCode,
} from "@/shared/api/errors";
import type { BookingDetail, InspectionDto } from "@/shared/types/domain";
import { formatDateTime } from "@/shared/utils/dates";
import { ErrorState, LoadingState } from "@/shared/components/states";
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

const TYPE_ORDER: Record<string, number> = { checkin: 0, checkout: 1 };

/**
 * Check-in / check-out records for the customer (ADR-0011). Renders nothing
 * until the booking says an inspection exists; then loads the full records
 * with their signed media and offers confirm / dispute while one is
 * `submitted`. Confirming (or disputing) finalizes the record and moves
 * the booking — check-in → `active`, check-out → `returned` — server-side.
 */
export function InspectionsSection({ booking }: { booking: BookingDetail }) {
  const tr = useTranslate();
  // `inspections` is required on the wire (spec §5) but absent from
  // pre-expansion backends — never let a missing array break the page.
  const hasAny = (booking.inspections ?? []).length > 0;
  const query = useBookingInspections(booking.id, hasAny);

  if (!hasAny) return null;

  if (query.isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{tr("Vehicle inspections")}</CardTitle>
        </CardHeader>
        <CardContent>
          <LoadingState label={tr("Loading inspections…")} className="py-6" />
        </CardContent>
      </Card>
    );
  }
  if (query.isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{tr("Vehicle inspections")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorState
            title={tr("Could not load the inspections")}
            message={getErrorMessage(query.error, "Please try again.")}
            onRetry={() => query.refetch()}
            className="py-8"
          />
        </CardContent>
      </Card>
    );
  }

  const inspections = [...(query.data ?? [])].sort(
    (a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9),
  );
  if (inspections.length === 0) return null;

  return (
    <div className="space-y-4">
      {inspections.map((inspection) => (
        <InspectionCard
          key={inspection.id}
          booking={booking}
          inspection={inspection}
        />
      ))}
    </div>
  );
}

/** Copy for the confirm/dispute-time codes (spec §0.2); else the server message. */
function describeActionError(error: unknown): string {
  if (isApiErrorCode(error, API_ERROR_CODES.INSPECTION_WRONG_STATE)) {
    return "This record can no longer be confirmed or disputed — it was already finalized. Refreshing…";
  }
  return getErrorMessage(error, "Your response could not be saved. Please try again.");
}

function InspectionCard({
  booking,
  inspection,
}: {
  booking: BookingDetail;
  inspection: InspectionDto;
}) {
  const tr = useTranslate();
  const meta = inspectionStatusMeta(inspection.status);
  const typeLabel = inspectionTypeLabel(inspection.type);
  const isCheckin = inspection.type === "checkin";
  const [disputing, setDisputing] = useState(false);

  const form = useForm<DisputeInspectionFormValues>({
    resolver: zodResolver(disputeInspectionSchema),
    defaultValues: { note: "" },
  });

  // Both hooks refresh the booking (also on a WRONG_STATE answer, which
  // means someone finalized it first); closing the note form is ours.
  const confirm = useConfirmInspection(booking.id);
  const dispute = useDisputeInspection(booking.id);

  function submitDispute(values: DisputeInspectionFormValues) {
    dispute.mutate(
      { inspectionId: inspection.id, note: values.note },
      {
        onSuccess: () => {
          form.reset();
          setDisputing(false);
        },
      },
    );
  }
  const busy = confirm.isPending || dispute.isPending;
  const actionError = confirm.isError
    ? confirm.error
    : dispute.isError
      ? dispute.error
      : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardCheck className="h-4 w-4" />
            {tr("{0} inspection", tr(typeLabel))}
          </CardTitle>
          <Badge variant={meta.tone}>{tr(meta.label)}</Badge>
        </div>
        <CardDescription>
          {isCheckin
            ? tr("Recorded by {0} when handing the car over.", booking.agency.name)
            : tr("Recorded by {0} when the car came back.", booking.agency.name)}
          {inspection.submittedAt
            ? " " + tr("Submitted {0}.", formatDateTime(inspection.submittedAt, tr.language))
            : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {inspection.status === "draft" ? (
          <p className="text-muted-foreground">
            {tr("The host is still preparing this record. You will be asked to confirm it once it is submitted.")}
          </p>
        ) : null}

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-[var(--radius-sm)] bg-muted/60 p-3">
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">
              {tr("Odometer")}
            </dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {inspection.odometerKm !== null
                ? `${inspection.odometerKm.toLocaleString("en-US")} km`
                : tr("Not recorded")}
            </dd>
          </div>
          <div className="rounded-[var(--radius-sm)] bg-muted/60 p-3">
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">
              {tr("Fuel level")}
            </dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {fuelLevelText(inspection.fuelLevelEighths)}
            </dd>
          </div>
          <div className="rounded-[var(--radius-sm)] bg-muted/60 p-3">
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">
              {tr("Damage")}
            </dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {inspection.damageFlagged ? (
                <span className="inline-flex items-center gap-1 text-warning">
                  <AlertTriangle className="h-3.5 w-3.5" />{" "}{tr("Flagged by the host")}
                </span>
              ) : (
                tr("None flagged")
              )}
            </dd>
          </div>
        </dl>

        {inspection.damageNotes ? (
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {tr("Host's notes")}
            </p>
            <p className="mt-1 whitespace-pre-line rounded-[var(--radius-sm)] bg-muted/60 p-3 leading-relaxed text-foreground">
              {inspection.damageNotes}
            </p>
          </div>
        ) : null}

        <div>
          <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
            {tr("Photos and videos")}
          </p>
          <InspectionMediaGrid media={inspection.media} />
        </div>

        {inspection.status === "confirmed" ? (
          <p className="text-muted-foreground">
            {tr("You confirmed this record on")}{" "}
            {formatDateTime(inspection.customerConfirmedAt, tr.language)}.
          </p>
        ) : inspection.status === "confirmed_absent" ? (
          <p className="text-muted-foreground">
            {tr("The host recorded this without you present")}
            {inspection.customerAbsentReason
              ? `: “${inspection.customerAbsentReason}”`
              : ""}
            {tr(". If you disagree with it, contact us through the booking chat.")}
          </p>
        ) : inspection.status === "disputed" ? (
          <div className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-3 text-red-800">
            <p className="font-medium">{tr("You disputed this record.")}</p>
            {inspection.customerDisputeNote ? (
              <p className="mt-1 whitespace-pre-line">
                “{inspection.customerDisputeNote}”
              </p>
            ) : null}
            <p className="mt-1 text-xs text-red-700">
              {tr("Our team has been alerted and will take your note into account in any damage claim.")}
            </p>
          </div>
        ) : inspection.status === "void" ? (
          <p className="text-muted-foreground">
            {tr("This record was voided when the booking was cancelled.")}
          </p>
        ) : null}

        {inspection.status === "submitted" ? (
          <div className="space-y-3 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm text-amber-900">
              <span className="font-semibold">{tr("Please review this record.")}</span>{" "}
              {isCheckin
                ? tr("Confirming means you agree with the car's condition at hand-over and starts your rental.")
                : tr("Confirming means you agree with the car's condition at return and closes the rental. Your deposit is released after the dispute window unless the host reports damage.")}{" "}
              {tr("If something is wrong, dispute it with a note — the rental still proceeds, and our team reviews your note.")}
            </p>

            {!disputing ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => confirm.mutate(inspection.id)}
                >
                  {confirm.isPending ? tr("Confirming…") : tr("Confirm the record")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setDisputing(true)}
                >
                  {tr("Dispute")}
                </Button>
              </div>
            ) : (
              <form
                noValidate
                className="space-y-3"
                onSubmit={form.handleSubmit(submitDispute)}
              >
                <div className="space-y-1.5">
                  <Label htmlFor={`dispute-${inspection.id}`}>
                    {tr("What do you disagree with?")}
                  </Label>
                  <Textarea
                    id={`dispute-${inspection.id}`}
                    placeholder={tr("e.g. The scratch on the rear bumper was already there at pickup.")}
                    maxLength={INSPECTION_DISPUTE_NOTE_MAX}
                    autoFocus
                    disabled={busy}
                    aria-invalid={!!form.formState.errors.note}
                    {...form.register("note")}
                  />
                  {form.formState.errors.note ? (
                    <p className="text-sm text-destructive">
                      {form.formState.errors.note.message}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                  >
                    {dispute.isPending ? tr("Sending…") : tr("Send dispute")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      form.reset();
                      setDisputing(false);
                    }}
                  >
                    {tr("Back")}
                  </Button>
                </div>
              </form>
            )}

            {actionError ? (
              <p className="text-sm text-destructive" role="alert">
                {tr(describeActionError(actionError))}
              </p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
