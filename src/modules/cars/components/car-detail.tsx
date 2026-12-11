"use client";

import {
  useMemo,
  useState,
} from "react";
import Image from "next/image";
import { isOptimizableImage } from "@/shared/config/media";
import Link from "next/link";
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  FileText,
  Fuel,
  Gauge,
  MapPin,
  Palette,
  Users,
} from "lucide-react";
import {
  useCarAvailability,
  useCarDetail,
} from "@/modules/cars/hooks/cars.hook";
import { PrivateHostBadge } from "@/modules/agencies/components/private-host-badge";
import { addDaysIso } from "@/shared/components/date-range-picker";
import { carGallery } from "@/modules/cars/helpers/cars.helper";
import { CarPhotoPlaceholder } from "@/modules/cars/components/car-photo-placeholder";
import { RentalPolicyCard } from "@/modules/cars/components/rental-policy-card";
import { AgencyModerationActions } from "@/modules/moderation/components/moderation-actions";
import type {
  CarDetailAgencyDto,
  Period,
} from "@/shared/types/domain";
import {
  formatIsoDate,
  businessTodayIso,
} from "@/shared/utils/dates";
import {
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/lib/utils";
import { BookingPanel } from "@/modules/bookings/components/booking-panel";

/** How far ahead the availability window (and the picker) reaches. */
const AVAILABILITY_DAYS = 90;

export function CarDetail({
  carId,
  initialFrom,
  initialTo,
}: {
  carId: string;
  initialFrom?: string;
  initialTo?: string;
}) {
  const carQuery = useCarDetail(carId);

  // ONE availability fetch feeds both the blocked-days list and the date
  // picker (same key → TanStack dedupes; the server owns availability).
  const availabilityFrom = businessTodayIso();
  const availabilityTo = addDaysIso(availabilityFrom, AVAILABILITY_DAYS);
  const availabilityQuery = useCarAvailability(
    carId,
    availabilityFrom,
    availabilityTo,
  );
  const occupied = useMemo(
    () => availabilityQuery.data?.occupied ?? [],
    [availabilityQuery.data],
  );

  if (carQuery.isPending) return <LoadingState label="Loading car…" />;
  if (carQuery.isError) {
    return (
      <ErrorState
        title="Could not load this car"
        message={carQuery.error.message}
        onRetry={() => carQuery.refetch()}
      />
    );
  }

  const car = carQuery.data;
  const gallery = carGallery(car);
  const specs = [
    { icon: Gauge, label: "Transmission", value: car.transmission },
    { icon: Fuel, label: "Fuel", value: car.fuel },
    { icon: Users, label: "Seats", value: String(car.seats) },
    { icon: Palette, label: "Color", value: car.color },
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        <PhotoGallery
          photos={gallery}
          alt={`${car.make.name} ${car.model.name}`}
        />

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl text-foreground md:text-4xl">
            {car.make.name} {car.model.name} {car.year}
          </h1>
          <Badge variant="accent" className="capitalize">
            {car.category}
          </Badge>
        </div>

        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            Offered by{" "}
            <Link
              href={`/agencies/${car.agency.slug}`}
              className="font-medium text-foreground underline-offset-2 hover:text-primary hover:underline"
            >
              {car.agency.name}
            </Link>
          </span>
          <PrivateHostBadge kind={car.agency.kind} />
        </p>

        {/* Elegant spec grid. */}
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {specs.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.label}
                className="rounded-[var(--radius-sm)] border border-border bg-surface p-4 shadow-sm"
              >
                <Icon className="h-5 w-5 text-primary" />
                <dt className="mt-2 text-xs uppercase tracking-wide text-muted-foreground">
                  {s.label}
                </dt>
                <dd className="mt-0.5 font-semibold capitalize text-foreground">
                  {s.value}
                </dd>
              </div>
            );
          })}
        </dl>

        <div className="mt-6 flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
          <span>
            <span className="font-medium text-foreground">
              {car.branch.name}
            </span>{" "}
            — {car.branch.city.name}
            <br />
            <span className="text-xs">
              The exact pickup address is shared once your booking is confirmed.
            </span>
          </span>
        </div>

        <AvailabilityCalendar
          occupied={occupied}
          isLoading={availabilityQuery.isLoading}
          isError={availabilityQuery.isError}
          onRetry={() => availabilityQuery.refetch()}
        />

        <RentalPolicyCard
          className="mt-6"
          depositCents={car.depositCents}
          depositRequired={car.depositRequired}
          agencyName={car.agency.name}
        />

        {/* Last in the column on purpose: it is the exit for a listing that
            is wrong, not part of deciding to rent it. Visible to guests. */}
        <AgencyModerationActions
          className="mt-6"
          agencyId={car.agency.id}
          agencyName={car.agency.name}
          carId={car.id}
          title="Something wrong here?"
          description={
            <>
              Tell our moderation team about this listing or about{" "}
              {car.agency.name}. Blocking them instead keeps their cars out of
              your search results and stops new bookings between you — quietly,
              and you can undo it.
            </>
          }
        />
      </div>

      <div className="space-y-4">
        <RentalConditions agency={car.agency} />
        {car.status === "paused" ? (
          <p className="text-sm text-muted-foreground" role="status">
            This car is temporarily unavailable for booking.
          </p>
        ) : (
          <BookingPanel
            car={car}
            initialFrom={initialFrom}
            initialTo={initialTo}
            occupied={occupied}
            availabilityWindow={{
              start: availabilityFrom,
              end: availabilityTo,
            }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Photo gallery from `carGallery(car)` — the car's REAL uploaded photos.
 * Large hero lead image + a thumbnail strip. When the agency hasn't uploaded
 * any, a branded neutral placeholder fills the hero slot (never stock — we
 * never show someone else's car).
 */
function PhotoGallery({ photos, alt }: { photos: string[]; alt: string }) {
  const [active, setActive] = useState(0);
  const lead = photos[active] ?? photos[0];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[var(--radius-lg)] bg-muted shadow-sm">
        {lead ? (
          <Image
            src={lead}
            unoptimized={!isOptimizableImage(lead)}
            alt={alt}
            fill
            sizes="(max-width: 1023px) calc(100vw - 32px), calc(92vw - 420px)"
            className="object-cover"
            priority
          />
        ) : (
          <CarPhotoPlaceholder label="Photos coming soon" />
        )}
      </div>
      {photos.length > 1 ? (
        <div className="grid grid-cols-4 gap-3">
          {photos.slice(0, 8).map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1}`}
              className={cn(
                "relative aspect-[4/3] overflow-hidden rounded-[var(--radius-sm)] bg-muted transition-all",
                active === i
                  ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                  : "opacity-80 hover:opacity-100",
              )}
            >
              <Image
                src={src}
                unoptimized={!isOptimizableImage(src)}
                alt={`${alt} photo ${i + 1}`}
                fill
                sizes="(max-width: 1023px) calc((100vw - 68px) / 4), calc((92vw - 456px) / 4)"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * "Rental conditions by {agency}" — the agency's own terms the customer
 * accepts at request time (frozen into the booking's agreement snapshot):
 * the free-text conditions and the deposit note. Rendered ABOVE the booking
 * widget so nobody requests without seeing them.
 *
 * NO DEPOSIT FIGURE HERE. The same page already states it twice, and better:
 * <RentalPolicyCard/> gives the amount with what actually happens to it (held
 * at check-in, not charged, released at check-out, and the claim path), and
 * the booking panel repeats it next to the card field. A bare number in a
 * third tile only invited the reader to wonder which one governs.
 */
function RentalConditions({ agency }: { agency: CarDetailAgencyDto }) {
  const [expanded, setExpanded] = useState(false);
  const conditions = agency.rentalConditions?.trim() ?? "";
  const long = conditions.length > 420;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-primary" />
          Rental conditions by {agency.name}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {agency.depositNote ? (
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">Deposit: </span>
            {agency.depositNote}
          </p>
        ) : null}

        {conditions ? (
          <div>
            <p
              className={cn(
                "whitespace-pre-line leading-relaxed text-muted-foreground",
                long && !expanded && "line-clamp-6",
              )}
            >
              {conditions}
            </p>
            {long ? (
              <button
                type="button"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary"
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? (
                  <>
                    Show less <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Read all conditions <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            ) : null}
          </div>
        ) : (
          <p className="text-muted-foreground">
            This agency has not published additional conditions. The platform
            Terms of Service and the cancellation policy still apply.
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          These conditions are saved with your booking exactly as they read
          today.
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Availability list for the next ~90 days: renders the server's blocked
 * windows (`Availability.occupied`, `Period[]`). The server owns
 * availability; this UI only reflects it — the booking panel's server
 * quote has the final word on any conflict.
 */
function AvailabilityCalendar({
  occupied,
  isLoading,
  isError,
  onRetry,
}: {
  occupied: Period[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarDays className="h-4 w-4" />
          Availability (next {AVAILABILITY_DAYS} days)
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingState label="Loading availability…" className="py-6" />
        ) : isError ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Availability could not be loaded. You can still request dates —
              the server always has the final word on conflicts.
            </p>
            <Button type="button" size="sm" variant="outline" onClick={onRetry}>
              Try again
            </Button>
          </div>
        ) : occupied.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No blocked dates in this window.
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {occupied.map((p) => (
              <li
                key={`${p.start}-${p.end}`}
                className="flex items-center gap-2"
              >
                <span className="h-2 w-2 rounded-full bg-red-500" />
                {formatIsoDate(p.start)} → {formatIsoDate(p.end)} (unavailable)
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Occupied ranges are half-open: the car is free again on the end date.
        </p>
      </CardContent>
    </Card>
  );
}
