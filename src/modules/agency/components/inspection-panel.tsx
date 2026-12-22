"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  UserX,
} from "lucide-react";
import {
  useCreateInspection,
  useMarkCustomerAbsent,
  usePickupRequest,
  useReturnRequest,
  useSubmitInspection,
  useUpdateInspection,
} from "@/modules/agency/hooks/agency.hook";
import { useAgencyInspections } from "@/modules/agency/hooks/agency.hook";
import {
  CUSTOMER_ABSENT_REASON_MAX,
  CUSTOMER_ABSENT_REASON_MIN,
  FUEL_LEVEL_OPTIONS,
  INSPECTION_NOTES_MAX,
  ODOMETER_MAX_KM,
  inspectionDetailsSchema,
} from "@/modules/agency/schema/agency.schema";
import type { InspectionDetailsFormValues } from "@/modules/agency/types/agency.types";
import { REQUIRED_INSPECTION_LABELS } from "@/modules/agency/helpers/agency.helper";
import { useInspectionUploads } from "@/modules/agency/hooks/inspection-uploads.hook";
import { usePermission } from "@/modules/agency/hooks/agency.hook";
import {
  InspectionMediaUploader,
  requiredShotsUploaded,
} from "@/modules/agency/components/inspection-media-uploader";
import { InspectionMediaGrid } from "@/modules/bookings/components/inspection-media-viewer";
import {
  API_ERROR_CODES,
  getApiErrorCode,
  getErrorMessage,
  isApiErrorCode,
} from "@/shared/api/errors";
import { InspectionStatusBadge } from "@/shared/components/claim-deposit-labels";
import { ReasonDialog } from "@/shared/components/reason-dialog";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";
import { Textarea } from "@/shared/components/ui/textarea";
import type {
  BookingDetail,
  InspectionDto,
  InspectionType,
} from "@/shared/types/domain";
import {
  businessTodayIso,
  formatDateTime,
  formatIsoDate,
} from "@/shared/utils/dates";
import {
  fuelLevelText,
  inspectionTypeLabel,
} from "@/shared/utils/lifecycle-labels";
import { cn } from "@/lib/utils";
/**
 * Check-in / check-out for the HOST (ADR-0011) — replaces the one-click
 * pickup/return buttons. Per type: start a draft → record odometer, fuel,
 * damage → upload the guided shots → submit for the customer's
 * confirmation; while the customer is deciding the host may record them as
 * absent; finalized records are read-only with the customer's verdict (and
 * dispute note). The booking transitions (accepted → active, active →
 * returned) happen server-side when a record finalizes. The legacy
 * "mark without an inspection" path stays for counter sales and platforms
 * with inspections switched off — the server answers INSPECTION_REQUIRED
 * when it is not allowed.
 */
export function InspectionPanel({ booking }: { booking: BookingDetail }) {
  const tr = useTranslate();
  // `inspections` is required on the wire (spec §5) but absent from
  // pre-expansion backends — never let a missing array break the page.
  const refs = booking.inspections ?? [];
  const query = useAgencyInspections(booking.id, refs.length > 0);

  const showCheckin =
    booking.state === "accepted" ||
    booking.state === "active" ||
    booking.state === "returned" ||
    booking.state === "settled" ||
    refs.some((r) => r.type === "checkin");
  const showCheckout =
    booking.state === "active" ||
    booking.state === "returned" ||
    booking.state === "settled" ||
    refs.some((r) => r.type === "checkout");
  if (!showCheckin && !showCheckout) return null;

  if (refs.length > 0 && query.isLoading) {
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
  if (refs.length > 0 && query.isError) {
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

  const inspections = query.data ?? [];
  const find = (type: InspectionType) =>
    inspections.find((i) => i.type === type && i.status !== "void") ??
    inspections.find((i) => i.type === type) ??
    null;

  return (
    <>
      {(booking.state === "active"
        ? (["checkout", "checkin"] as const)
        : (["checkin", "checkout"] as const)
      ).map((type) =>
        (type === "checkin" ? showCheckin : showCheckout) ? (
          <InspectionSection
            key={type}
            booking={booking}
            type={type}
            inspection={find(type)}
          />
        ) : null,
      )}
    </>
  );
}

function InspectionSection({
  booking,
  type,
  inspection,
}: {
  booking: BookingDetail;
  type: InspectionType;
  inspection: InspectionDto | null;
}) {
  const tr = useTranslate();
  if (inspection) {
    return <InspectionRecord booking={booking} inspection={inspection} />;
  }
  const canStart =
    (type === "checkin" && booking.state === "accepted") ||
    (type === "checkout" && booking.state === "active");
  if (canStart) return <StartInspectionCard booking={booking} type={type} />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardCheck className="h-4 w-4 text-primary" />
          {tr("{0} inspection", tr(inspectionTypeLabel(type)))}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {type === "checkin"
          ? tr("No check-in record — the car was handed over without an inspection.")
          : tr("No check-out record — the car was returned without an inspection.")}
      </CardContent>
    </Card>
  );
}

/** Copy for the draft-creation codes (spec §0.2); anything else → server message. */
function describeCreateError(error: unknown, type: InspectionType, tr: ReturnType<typeof useTranslate>): string {
  switch (getApiErrorCode(error)) {
    case API_ERROR_CODES.INSPECTION_EXISTS:
      return tr("This booking already has a {0} record. Refreshing…", tr(inspectionTypeLabel(type)).toLowerCase());
    case API_ERROR_CODES.INSPECTION_WRONG_STATE:
      return type === "checkin"
        ? "Check-in can only start on or after the pickup day, while the booking is accepted."
        : "Check-out can only start while the rental is active.";
    default:
      return getErrorMessage(
        error,
        "Could not start the inspection. Please try again.",
      );
  }
}

/** Copy for the legacy pickup/return codes. */
function describeLegacyError(error: unknown, type: InspectionType, tr: ReturnType<typeof useTranslate>): string {
  switch (getApiErrorCode(error)) {
    case API_ERROR_CODES.INSPECTION_REQUIRED:
      return tr("Start the {0} inspection above to continue.", tr(inspectionTypeLabel(type)).toLowerCase());
    default:
      return getErrorMessage(
        error,
        "Could not update the booking. Please try again.",
      );
  }
}

/**
 * No record yet and the booking is in the right state: the primary CTA
 * opens the draft (check-in also places the deposit hold server-side);
 * the secondary, subdued path is the legacy transition without a record.
 */
function StartInspectionCard({
  booking,
  type,
}: {
  booking: BookingDetail;
  type: InspectionType;
}) {
  const tr = useTranslate();
  const { can } = usePermission();
  const canHandle = can("bookings:handle");
  const [legacyConfirm, setLegacyConfirm] = useState(false);
  const label = inspectionTypeLabel(type);

  // Check-in opens on the pickup day (business calendar, like the server).
  const tooEarly =
    type === "checkin" && businessTodayIso() < booking.period.start;

  const createInspection = useCreateInspection(booking.id);
  const create = {
    isPending: createInspection.isPending,
    error: createInspection.error,
    mutate: () => createInspection.mutate({ type }),
  };

  // The legacy no-inspection transitions. The hooks refresh the booking;
  // closing the confirmation is this card's own.
  const pickup = usePickupRequest(booking.id);
  const markReturned = useReturnRequest(booking.id);
  const legacy = {
    isPending: pickup.isPending || markReturned.isPending,
    error: type === "checkin" ? pickup.error : markReturned.error,
    mutate: () => {
      const closeConfirm = { onSuccess: () => setLegacyConfirm(false) };
      if (type === "checkin") pickup.mutate(undefined, closeConfirm);
      else markReturned.mutate(undefined, closeConfirm);
    },
  };

  const busy = create.isPending || legacy.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardCheck className="h-4 w-4 text-primary" />
          {tr("{0} inspection", tr(label))}
        </CardTitle>
        <CardDescription>
          {type === "checkin"
            ? tr("Record the car's condition with the customer before handing over the keys. If a deposit is required, starting check-in places a hold on the customer's card. The rental starts when the customer confirms the record.")
            : tr("Record the car's condition as it comes back. The rental closes and the dispute window starts once the customer confirms the record — or once you mark them absent.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!canHandle ? (
          <p className="text-sm text-muted-foreground">
            {tr("You need the \"Manage bookings and inspections\" permission to run inspections.")}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                disabled={busy || tooEarly}
                onClick={() => create.mutate()}
              >
                {create.isPending
                  ? tr("Starting…")
                  : tr("Start {0}", tr(label).toLowerCase())}
              </Button>
              {tooEarly ? (
                <p className="text-sm text-muted-foreground">
                  {tr("Opens on the pickup day (")}{formatIsoDate(booking.period.start, tr.language)}
                  ).
                </p>
              ) : null}
            </div>
            {create.error ? (
              <p className="text-sm text-destructive" role="alert">
                {tr(describeCreateError(create.error, type, tr))}
              </p>
            ) : null}

            <div className="border-t border-border pt-3">
              {legacyConfirm ? (
                <div className="space-y-2 rounded-[var(--radius-sm)] border border-border p-3">
                  <p className="text-sm text-muted-foreground">
                    {type === "checkin"
                      ? tr("Move the booking to active without a condition record. Only allowed for counter sales or when the platform does not require inspections — there will be no evidence for a damage claim.")
                      : tr("Close the rental without a condition record. Only allowed for counter sales or when the platform does not require inspections — a damage claim will have no check-out evidence.")}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => legacy.mutate()}
                    >
                      {legacy.isPending
                        ? tr("Saving…")
                        : type === "checkin"
                          ? tr("Confirm — mark picked up")
                          : tr("Confirm — mark returned")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setLegacyConfirm(false)}
                    >
                      {tr("Back")}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0 text-muted-foreground"
                  disabled={busy}
                  onClick={() => setLegacyConfirm(true)}
                >
                  {type === "checkin"
                    ? tr("Mark picked up without an inspection")
                    : tr("Mark returned without an inspection")}
                </Button>
              )}
              {legacy.error ? (
                <p className="mt-2 text-sm text-destructive" role="alert">
                  {tr(describeLegacyError(legacy.error, type, tr))}
                </p>
              ) : null}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Copy for the submit-time codes (spec §0.2); anything else → server message. */
function describeSubmitError(error: unknown): string {
  switch (getApiErrorCode(error)) {
    case API_ERROR_CODES.INSPECTION_INCOMPLETE:
      return "The record is incomplete — the platform needs the odometer, the fuel level and the minimum photos before it can be submitted.";
    case API_ERROR_CODES.MEDIA_NOT_UPLOADED:
      return "Some files are still pending or failed. Wait for the uploads to finish — or remove the failed ones — and submit again.";
    case API_ERROR_CODES.DEPOSIT_NOT_HELD:
      return "The security deposit is not held yet. The customer has to complete the deposit hold (see the deposit card) before the check-in can be submitted.";
    case API_ERROR_CODES.DEPOSIT_REQUIRES_ACTION:
      return "The customer's bank is asking for a verification step on the deposit. Ask them to complete it in the app, then submit again.";
    case API_ERROR_CODES.INSPECTION_WRONG_STATE:
      return "This record can no longer be submitted — the booking moved on. Refreshing…";
    default:
      return getErrorMessage(
        error,
        "Could not submit the record. Please try again.",
      );
  }
}

function toFormValues(inspection: InspectionDto): InspectionDetailsFormValues {
  return {
    // NaN keeps the number field empty until the host types a reading.
    odometerKm: inspection.odometerKm ?? Number.NaN,
    fuelLevelEighths:
      inspection.fuelLevelEighths === null
        ? ""
        : String(inspection.fuelLevelEighths),
    damageFlagged: inspection.damageFlagged,
    damageNotes: inspection.damageNotes ?? "",
  };
}

function toUpdateInput(values: InspectionDetailsFormValues) {
  return {
    odometerKm: values.odometerKm,
    fuelLevelEighths: Number(values.fuelLevelEighths),
    damageFlagged: values.damageFlagged,
    damageNotes: values.damageNotes,
  };
}

/** One existing record: the draft editor, or the read-only facts + verdict. */
function InspectionRecord({
  booking,
  inspection,
}: {
  booking: BookingDetail;
  inspection: InspectionDto;
}) {
  const tr = useTranslate();
  const { can } = usePermission();
  const canHandle = can("bookings:handle");
  const label = inspectionTypeLabel(inspection.type);

  return (
    <Card className="min-w-0">
      <CardHeader className="max-sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardCheck className="h-4 w-4 text-primary" />
            {tr("{0} inspection", tr(label))}
          </CardTitle>
          <InspectionStatusBadge status={inspection.status} />
        </div>
        <CardDescription>
          {inspection.status === "draft"
            ? tr("Fill in the readings, upload the guided shots, then submit the record for the customer to confirm.")
            : inspection.submittedAt
              ? tr("Submitted {0}.", formatDateTime(inspection.submittedAt, tr.language))
              : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 max-sm:px-3 max-sm:pb-3">
        {inspection.status === "draft" && canHandle ? (
          <DraftEditor booking={booking} inspection={inspection} />
        ) : (
          <>
            <InspectionFacts inspection={inspection} />
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                {tr("Photos and videos")}
              </p>
              <InspectionMediaGrid media={inspection.media} />
            </div>
            <InspectionVerdict
              booking={booking}
              inspection={inspection}
              canHandle={canHandle}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function InspectionFacts({ inspection }: { inspection: InspectionDto }) {
  const tr = useTranslate();
  return (
    <div className="space-y-3 text-sm">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Fact
          label={tr("Odometer")}
          value={
            inspection.odometerKm !== null
              ? `${inspection.odometerKm.toLocaleString("en-US")} km`
              : tr("Not recorded")
          }
        />
        <Fact
          label={tr("Fuel level")}
          value={tr(fuelLevelText(inspection.fuelLevelEighths))}
        />
        <Fact
          label={tr("Damage")}
          value={inspection.damageFlagged ? "Flagged" : "None flagged"}
          alert={inspection.damageFlagged}
        />
      </dl>
      {inspection.damageNotes ? (
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {tr("Notes")}
          </p>
          <p className="mt-1 whitespace-pre-line rounded-[var(--radius-sm)] bg-muted/60 p-3 leading-relaxed text-foreground">
            {inspection.damageNotes}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function Fact({
  label,
  value,
  alert = false,
}: {
  label: string;
  value: string;
  alert?: boolean;
}) {
  return (
    <div className="rounded-[var(--radius-sm)] bg-muted/60 p-3">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd
        className={cn(
          "mt-0.5 font-semibold",
          alert
            ? "inline-flex items-center gap-1 text-warning"
            : "text-foreground",
        )}
      >
        {alert ? <AlertTriangle className="h-3.5 w-3.5" /> : null}
        {value}
      </dd>
    </div>
  );
}

/** Copy for the customer-absent codes. */
function describeAbsentError(error: unknown): string | undefined {
  if (isApiErrorCode(error, API_ERROR_CODES.INSPECTION_WRONG_STATE)) {
    return "The customer already answered this record — refresh the page to see their verdict.";
  }
  return undefined;
}

/** What happened after submission, plus the "customer absent" action while waiting. */
function InspectionVerdict({
  booking,
  inspection,
  canHandle,
}: {
  booking: BookingDetail;
  inspection: InspectionDto;
  canHandle: boolean;
}) {
  const tr = useTranslate();
  const [absentOpen, setAbsentOpen] = useState(false);
  const markAbsent = useMarkCustomerAbsent(booking.id);
  const isCheckin = inspection.type === "checkin";

  switch (inspection.status) {
    case "draft":
      return (
        <p className="text-sm text-muted-foreground">
          {tr("This draft is waiting for someone with the \"Manage bookings and inspections\" permission to complete it.")}
        </p>
      );
    case "submitted":
      return (
        <div className="space-y-3 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p>
            <span className="font-semibold">{tr("Waiting for the customer.")}</span>{" "}
            {isCheckin
              ? tr("They confirm the record in their app — the rental becomes active as soon as they do.")
              : tr("They confirm the record in their app — the rental closes and the dispute window starts as soon as they do.")}{" "}
            {tr("If they are not present or cannot respond, record them as absent to finalize without their confirmation.")}
          </p>
          {canHandle ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAbsentOpen(true)}
            >
              <UserX className="h-4 w-4" />
              {tr("Customer absent")}
            </Button>
          ) : null}
          <ReasonDialog
            open={absentOpen}
            onClose={() => setAbsentOpen(false)}
            title={tr("Finalize without the customer?")}
            description={tr("The record is finalized as recorded by you, without the customer's confirmation, and the booking moves on. The customer is notified and keeps the right to dispute a damage claim.")}
            field={{
              label: tr("Why the customer could not confirm"),
              placeholder:
                tr("e.g. The customer left before the walk-around was finished"),
              hint: tr("Shown to the customer and to our team."),
              minLength: CUSTOMER_ABSENT_REASON_MIN,
              maxLength: CUSTOMER_ABSENT_REASON_MAX,
            }}
            confirmLabel={tr("Finalize as customer absent")}
            mapError={(error) => tr(describeAbsentError(error))}
            onConfirm={async (value) => {
              // `mutateAsync` so the dialog can await the outcome and stay
              // open on failure; the hook owns the refresh.
              await markAbsent.mutateAsync({
                inspectionId: inspection.id,
                reason: value ?? "",
              });
            }}
          />
        </div>
      );
    case "confirmed":
      return (
        <p className="rounded-[var(--radius-sm)] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {tr("Confirmed by the customer on")}{" "}
          {formatDateTime(inspection.customerConfirmedAt, tr.language)}.
        </p>
      );
    case "confirmed_absent":
      return (
        <p className="rounded-[var(--radius-sm)] border border-border bg-muted/60 p-3 text-sm text-muted-foreground">
          {tr("Finalized without the customer")}
          {inspection.customerAbsentReason
            ? `: “${inspection.customerAbsentReason}”`
            : ""}
          {inspection.finalizedAt
            ? ` (${formatDateTime(inspection.finalizedAt, tr.language)})`
            : ""}
          .
        </p>
      );
    case "disputed":
      return (
        <div className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-medium">{tr("The customer disputed this record.")}</p>
          {inspection.customerDisputeNote ? (
            <p className="mt-1 whitespace-pre-line">
              “{inspection.customerDisputeNote}”
            </p>
          ) : null}
          <p className="mt-1 text-xs text-red-700">
            {tr("The booking still moved on. Our team was alerted and weighs the note in any damage claim on this booking.")}
          </p>
        </div>
      );
    case "void":
      return (
        <p className="text-sm text-muted-foreground">
          {tr("This record was voided when the booking was cancelled.")}
        </p>
      );
    default:
      return null;
  }
}

/**
 * The editable draft: readings form + media uploader + submit. "Save
 * details" persists the readings alone; "Submit" validates, saves any
 * unsaved change, then hands the record to the customer.
 */
function DraftEditor({
  booking,
  inspection,
}: {
  booking: BookingDetail;
  inspection: InspectionDto;
}) {
  const tr = useTranslate();
  const uploads = useInspectionUploads(booking.id, inspection);
  const isCheckin = inspection.type === "checkin";

  const form = useForm<InspectionDetailsFormValues>({
    resolver: zodResolver(inspectionDetailsSchema),
    defaultValues: toFormValues(inspection),
  });
  const damageFlagged = form.watch("damageFlagged");

  // Both hooks own the cache (the save keeps the row's media, the submit
  // replaces the row and refreshes the booking); re-seeding this form from
  // what came back is its own business.
  const saveInspection = useUpdateInspection(booking.id);
  const submitInspection = useSubmitInspection(booking.id);

  const reseed = {
    onSuccess: (updated: InspectionDto) => form.reset(toFormValues(updated)),
  };

  const save = {
    isPending: saveInspection.isPending,
    error: saveInspection.error,
    mutate: (values: InspectionDetailsFormValues) =>
      saveInspection.mutate(
        { inspectionId: inspection.id, values: toUpdateInput(values) },
        reseed,
      ),
  };

  const submit = {
    isPending: saveInspection.isPending || submitInspection.isPending,
    error: submitInspection.error,
    // Unsaved readings go up FIRST: what is submitted must be what is on
    // screen, and the server reads the stored row, not this form.
    mutate: (values: InspectionDetailsFormValues) => {
      void (async () => {
        if (form.formState.isDirty) {
          await saveInspection.mutateAsync(
            { inspectionId: inspection.id, values: toUpdateInput(values) },
            reseed,
          );
        }
        submitInspection.mutate(inspection.id);
      })();
    },
  };

  const busy = save.isPending || submit.isPending;
  const uploadedShots = requiredShotsUploaded(inspection.media);
  const shotsReady = uploadedShots === REQUIRED_INSPECTION_LABELS.length;
  const readingsSaved =
    inspection.odometerKm !== null && inspection.fuelLevelEighths !== null;
  const depositBlocking =
    isCheckin &&
    booking.deposit != null &&
    booking.deposit.status !== "held" &&
    booking.deposit.status !== "waived";
  const filesFailed = uploads.rows.some((file) => file.status === "error");
  const filesUpdating = uploads.inFlight || uploads.removingUploadedId != null;
  const filesReady = shotsReady && !filesUpdating && !filesFailed;
  const canSubmit = filesReady && !busy;

  const fieldError = (name: keyof InspectionDetailsFormValues) =>
    form.formState.errors[name]?.message;

  return (
    <div className="min-w-0 space-y-5">
      <nav
        aria-label={tr("Inspection sections")}
        className="sticky top-0 z-20 -mx-1 grid grid-cols-3 rounded-2xl border border-border bg-surface p-1 shadow-sm md:hidden"
      >
        {[
          ["readings", tr("Readings")],
          [
            "photos",
            tr("Photos") + " " + uploadedShots + "/" + REQUIRED_INSPECTION_LABELS.length,
          ],
          ["review", tr("Review")],
        ].map(([section, text]) => (
          <button
            key={section}
            type="button"
            className="min-h-11 rounded-xl text-xs font-bold text-primary hover:bg-muted active:bg-accent-soft"
            onClick={() =>
              document
                .getElementById(inspection.id + "-" + section)
                ?.scrollIntoView({ block: "start" })
            }
          >
            {text}
          </button>
        ))}
      </nav>
      <form
        id={inspection.id + "-readings"}
        noValidate
        className="scroll-mt-20 space-y-4 max-md:[&_input:not([type=checkbox])]:min-h-12 max-md:[&_input]:text-base max-md:[&_select]:min-h-12 max-md:[&_select]:text-base max-md:[&_textarea]:text-base"
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
      >
        <div className="grid gap-3 min-[370px]:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`odometer-${inspection.id}`}>{tr("Odometer (km)")}</Label>
            <Input
              id={`odometer-${inspection.id}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={ODOMETER_MAX_KM}
              step={1}
              placeholder={tr("e.g. 48210")}
              disabled={busy}
              aria-invalid={!!fieldError("odometerKm")}
              {...form.register("odometerKm", { valueAsNumber: true })}
            />
            {fieldError("odometerKm") ? (
              <p className="text-sm text-destructive">
                {fieldError("odometerKm")}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`fuel-${inspection.id}`}>{tr("Fuel level")}</Label>
            <Select
              id={`fuel-${inspection.id}`}
              disabled={busy}
              aria-invalid={!!fieldError("fuelLevelEighths")}
              {...form.register("fuelLevelEighths")}
            >
              <option value="">{tr("Choose…")}</option>
              {FUEL_LEVEL_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {tr(o.label)}
                </option>
              ))}
            </Select>
            {fieldError("fuelLevelEighths") ? (
              <p className="text-sm text-destructive">
                {fieldError("fuelLevelEighths")}
              </p>
            ) : null}
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-border p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 accent-primary"
            disabled={busy}
            {...form.register("damageFlagged")}
          />
          <span>
            <span className="font-medium text-foreground">
              {isCheckin
                ? tr("The car has pre-existing damage")
                : tr("The car came back with new damage")}
            </span>
            <span className="block text-muted-foreground">
              {isCheckin
                ? tr("Note every existing mark now — the customer is not liable for what is recorded here.")
                : booking.deposit?.status === "held"
                  ? tr("Flagging keeps the customer's deposit on hold so you can file a claim during the dispute window.")
                  : tr("Describe any new damage and attach photos. This booking has no active deposit hold.")}
            </span>
          </span>
        </label>

        <div className="space-y-1.5">
          <Label htmlFor={`notes-${inspection.id}`}>
            {damageFlagged ? tr("Damage notes") : tr("Notes (optional)")}
          </Label>
          <Textarea
            id={`notes-${inspection.id}`}
            placeholder={
              damageFlagged
                ? tr("Where, what and how big — e.g. 10 cm scratch on the rear bumper, left side.")
                : tr("Anything worth recording about the car's condition.")
            }
            maxLength={INSPECTION_NOTES_MAX}
            disabled={busy}
            aria-invalid={!!fieldError("damageNotes")}
            {...form.register("damageNotes")}
          />
          {fieldError("damageNotes") ? (
            <p className="text-sm text-destructive">
              {fieldError("damageNotes")}
            </p>
          ) : null}
        </div>

        {save.error ? (
          <p className="text-sm text-destructive" role="alert">
            {getErrorMessage(
              save.error,
              "Could not save the readings. Please try again.",
            )}
          </p>
        ) : null}

        <Button
          type="submit"
          size="sm"
          variant="outline"
          className="max-md:min-h-11 max-md:w-full"
          disabled={busy || !form.formState.isDirty}
        >
          {save.isPending ? tr("Saving…") : tr("Save details")}
        </Button>
      </form>

      <div className="scroll-mt-20" id={inspection.id + "-photos"}>
        <InspectionMediaUploader
          inspection={inspection}
          uploads={uploads}
          disabled={busy}
        />
      </div>

      <div
        id={inspection.id + "-review"}
        className="scroll-mt-20 space-y-3 rounded-2xl border border-border bg-muted/40 p-3 sm:p-4"
      >
        <p className="text-sm font-semibold text-foreground">
          {tr("Ready to submit?")}
        </p>
        <ul className="space-y-1 text-sm">
          <Check done={readingsSaved || form.formState.isDirty}>
            {tr("Odometer and fuel level recorded")}
            {!readingsSaved && form.formState.isDirty
              ? " " + tr("(saved on submit)")
              : ""}
          </Check>
          <Check done={shotsReady}>
            {tr("Required photos uploaded ({0}/{1})", uploadedShots, REQUIRED_INSPECTION_LABELS.length)}
          </Check>
          {(filesUpdating || filesFailed || shotsReady) && (
            <Check done={filesReady}>
              {filesFailed
                ? tr("Retry or remove failed files before submitting.")
                : filesUpdating ? tr("Updating files…") : tr("All uploads finished")}
            </Check>
          )}
          {isCheckin && booking.deposit != null && booking.deposit.status !== "waived" ? (
            <Check done={!depositBlocking}>
              {depositBlocking
                ? tr("Security deposit not held yet — see the deposit card")
                : tr("Security deposit in place")}
            </Check>
          ) : null}
        </ul>
        <Button
          type="button"
          disabled={!canSubmit}
          className="h-auto min-h-12 w-full whitespace-normal px-3 py-3 text-center"
          onClick={() => form.handleSubmit((values) => submit.mutate(values))()}
        >
          {submit.isPending
            ? tr("Submitting…")
            : tr("Submit for customer confirmation")}
        </Button>
        {submit.error ? (
          <p className="text-sm text-destructive" role="alert">
            {tr(describeSubmitError(submit.error))}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {tr("The customer gets a notification to confirm or dispute the record.")}
          {isCheckin
            ? " " + tr("The rental becomes active when they confirm (or when you mark them absent).")
            : " " + tr("The rental closes when they confirm (or when you mark them absent), and the dispute window starts.")}
        </p>
      </div>
    </div>
  );
}

function Check({
  done,
  children,
}: {
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-2",
        done ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {done ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
      ) : (
        <Circle className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <span>{children}</span>
    </li>
  );
}
