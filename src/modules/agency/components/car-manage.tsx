"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import Link from "next/link";

import { ArrowLeft, ImagePlus } from "lucide-react";
import {
  useAgencySession,
  useAllFleet,
  usePermission,
  useUpdateCar,
} from "@/modules/agency/hooks/agency.hook";
import {
  CarRegistrationDocumentCard,
} from "@/modules/agency/components/car-registration-document";
import { CarForm } from "@/modules/agency/components/new-car-form";
import { PermissionGate } from "@/modules/agency/components/permission-gate";
import { carPhoto } from "@/modules/cars/helpers/cars.helper";
import {
  CarPhotoPlaceholder,
} from "@/modules/cars/components/car-photo-placeholder";
import {
  API_ERROR_CODES,
  getApiErrorCode,
  getErrorMessage,
} from "@/shared/api/errors";
import type { AgencyCar, CarStatus } from "@/shared/types/domain";
import { formatMoneyCents } from "@/shared/utils/money";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
const STATUS_VARIANT: Record<CarStatus, "secondary" | "success" | "warning"> = {
  draft: "secondary",
  active: "success",
  paused: "warning",
};

/**
 * The car's deposit as one line of host copy. `depositOverrideCents` is the
 * stored decision (null = inherit, 0 = none, > 0 = own amount) and
 * `resolvedDepositCents` is what the car -> agency -> platform chain yields
 * from it today — an inheriting car has no figure of its own to print.
 */
function depositSummary(car: AgencyCar): string {
  if (car.depositOverrideCents === null) {
    return car.depositRequired
      ? `inherited deposit ${formatMoneyCents(car.resolvedDepositCents)}`
      : "no deposit inherited";
  }
  return car.depositRequired
    ? `deposit ${formatMoneyCents(car.depositOverrideCents)}`
    : "no deposit";
}

/**
 * /agency/fleet/[carId] — one car: publish/pause, edit the listing, the
 * registration document and a shortcut to the gallery. The agency has no
 * single-car read, so the car comes from the fleet walk (`useAllFleet`);
 * every mutation invalidates the fleet prefix so the row and this page
 * agree.
 */
export function CarManage({ carId }: { carId: string }) {
  return (
    <PermissionGate permission="fleet:read">
      <CarManageBody carId={carId} />
    </PermissionGate>
  );
}

function CarManageBody({ carId }: { carId: string }) {
  const tr = useTranslate();
  const fleet = useAllFleet();
  const { can } = usePermission();
  const canWrite = can("fleet:write");

  if (fleet.isLoading) return <LoadingState label={tr("Loading car…")} />;
  if (fleet.isError) {
    return (
      <ErrorState
        title={tr("Could not load this car")}
        message={getErrorMessage(fleet.error, "Please try again.")}
        onRetry={() => void fleet.refetch()}
      />
    );
  }

  const car = fleet.cars.find((c) => c.id === carId);
  if (!car) {
    return (
      <EmptyState
        title={tr("This car is not in your fleet")}
        description={tr("It may have been removed, or the link is from another agency.")}
        action={
          <Link href="/agency/fleet" className={buttonVariants({ variant: "outline" })}>
            {tr("Back to fleet")}
          </Link>
        }
      />
    );
  }

  const photo = carPhoto(car);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link
          href="/agency/fleet"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {tr("Back to fleet")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-border bg-muted">
            <CoverThumb photo={photo} />
          </div>
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
              {car.make.name} {car.model.name} {car.year}
              <Badge variant={STATUS_VARIANT[car.status]}>{car.status}</Badge>
            </h1>
            <p className="text-sm text-muted-foreground">
              {car.plate ? `${car.plate} · ` : ""}
              {formatMoneyCents(car.hostDailyRateCents)}/day ·{" "}
              {tr(depositSummary(car))}
            </p>
          </div>
        </div>
      </div>

      {canWrite ? <PublishCard car={car} /> : null}

      <CarRegistrationDocumentCard carId={car.id} canUpload={canWrite} />

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{tr("Listing details")}</CardTitle>
            <CardDescription>
              {tr("Catalog make/model, specs, the private plate, your daily rate and the security deposit.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CarForm mode="edit" car={car} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="font-medium text-foreground">{tr("Photos")}</p>
            <p className="text-sm text-muted-foreground">
              {car.photos.length}{" "}{tr("photo")}{car.photos.length === 1 ? "" : "s"}{" "}{tr("— the first one is the cover on search results.")}
            </p>
          </div>
          {canWrite ? (
            <Link
              href={`/agency/fleet/${car.id}/photos`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ImagePlus className="mr-1.5 h-4 w-4" />
              {tr("Manage photos")}
            </Link>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

/** Copy for the activation gates (spec §4/B6); anything else → server message. */
function describeStatusError(error: unknown): {
  message: string;
  action?: { label: string; href: string };
} {
  switch (getApiErrorCode(error)) {
    case API_ERROR_CODES.HOST_AGREEMENT_REQUIRED:
      return {
        message:
          "Sign the host agreement before publishing a car. The owner can do it from Settings.",
        action: { label: "Open settings", href: "/agency/settings" },
      };
    case API_ERROR_CODES.CAR_REGISTRATION_REQUIRED:
      return {
        message:
          "This car's registration document must be uploaded and verified by our team before it can be published.",
      };
    default:
      return {
        message: getErrorMessage(error, "Could not change the car's status."),
      };
  }
}

function PublishCard({ car }: { car: AgencyCar }) {
  const tr = useTranslate();
  const session = useAgencySession();
  const agency = session.data?.agency;

  const updateCar = useUpdateCar(car.id);
  const setStatus = {
    isPending: updateCar.isPending,
    isError: updateCar.isError,
    error: updateCar.error,
    mutate: (status: CarStatus) => updateCar.mutate({ status }),
  };

  // Proactive hints mirroring the server gates — the server still decides.
  const agreementMissing = agency?.hostAgreementSigned === false;
  const registrationMissing =
    agency?.kind === "individual" && car.registration?.status !== "verified";
  const notVerified =
    agency !== undefined && agency.verificationStatus !== "verified";

  const error = setStatus.isError ? describeStatusError(setStatus.error) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{tr("Visibility")}</CardTitle>
        <CardDescription>
          {car.status === "active"
            ? tr("This car appears in search and accepts booking requests.")
            : car.status === "paused"
              ? tr("Paused — hidden from search; existing bookings are unaffected.")
              : tr("Draft — not visible to renters yet.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {car.status !== "active" ? (
          <ul className="space-y-1 text-xs text-muted-foreground">
            {notVerified ? (
              <li>{tr("· Your account must be verified by our team first.")}</li>
            ) : null}
            {agreementMissing ? (
              <li>
                {tr("· The host agreement is not signed —")}{" "}
                <Link href="/agency/settings" className="text-primary underline">
                  {tr("sign it in Settings")}
                </Link>
                .
              </li>
            ) : null}
            {registrationMissing ? (
              <li>{tr("· The registration document below must be verified.")}</li>
            ) : null}
          </ul>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {car.status !== "active" ? (
            <Button
              type="button"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate("active")}
            >
              {setStatus.isPending ? tr("Publishing…") : tr("Publish")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate("paused")}
            >
              {setStatus.isPending ? tr("Pausing…") : tr("Pause")}
            </Button>
          )}
          {car.status === "paused" ? (
            <Button
              type="button"
              variant="ghost"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate("draft")}
            >
              {tr("Back to draft")}
            </Button>
          ) : null}
        </div>

        {error ? (
          <div
            className="space-y-1 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-3"
            role="alert"
          >
            <p className="text-sm text-red-700">{tr(error.message)}</p>
            {error.action ? (
              <Link
                href={error.action.href}
                className="text-sm font-medium text-red-800 underline underline-offset-2"
              >
                {error.action.label}
              </Link>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * Cover thumb with fallback, matching the fleet list (BUG-002): a plain
 * `<img>` with no `onError` left a broken box when the photo existed but
 * failed to load — it only fell back to the placeholder when there was NO
 * photo. Now a failed load (404, S3 error, network) also degrades to the
 * branded placeholder.
 */
function CoverThumb({ photo }: { photo: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return <CarPhotoPlaceholder />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo}
      alt=""
      onError={() => setFailed(true)}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}
