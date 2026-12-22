"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import { SearchFilters } from "@/shared/components/search-filters";
import {
  matchesSearch,
  choices,
  pickupOptions,
  type FilterValues,
} from "@/shared/utils/search-filters";
import { BOOKING_STATES } from "@/shared/types/domain";
import Link from "next/link";
import { useMyBookings } from "@/modules/bookings/hooks/bookings.hook";
import { BookingStateBadge } from "@/shared/components/booking-state-badge";
import { formatMoneyCents } from "@/shared/utils/money";
import { formatIsoDate } from "@/shared/utils/dates";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { buttonVariants } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";

/** /account — the customer's bookings list. */
export default function AccountBookingsPage() {
  const tr = useTranslate();
  return (
    <div>
      <h1 className="mb-6 font-display text-3xl text-foreground">{tr("Rentals")}</h1>
      <RentalsList />
    </div>
  );
}

function RentalsList() {
  const tr = useTranslate();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<FilterValues>({});
  const query = useMyBookings();

  if (query.isLoading) return <LoadingState label={tr("Loading your bookings…")} />;
  if (query.isError) {
    return (
      <ErrorState
        title={tr("Could not load bookings")}
        message={query.error.message}
        onRetry={() => query.refetch()}
      />
    );
  }

  const bookings = query.data ?? [];

  if (bookings.length === 0) {
    return (
      <EmptyState
        title={tr("No bookings yet")}
        description={tr("Search for a car and send your first booking request.")}
        action={
          <Link href="/" className={buttonVariants({ variant: "default" })}>
            {tr("Find a car")}
          </Link>
        }
      />
    );
  }

  const matches = bookings.filter(
    (b) =>
      (!filters.state || filters.state === b.state) &&
      (!filters.pickup || filters.pickup === b.pickup.type) &&
      matchesSearch(search, [
        b.car.make,
        b.car.model,
        b.agency.name,
        b.branch.name,
        b.car.year,
      ]),
  );
  return (
    <div className="space-y-4">
      <SearchFilters
        label={tr("Search rentals")}
        title={tr("Rental filters")}
        placeholder={tr("Car, agency or branch")}
        search={search}
        onSearch={setSearch}
        filters={filters}
        onApply={setFilters}
        fields={[
          {
            key: "state",
            label: tr("Booking status"),
            options: choices(BOOKING_STATES),
          },
          { key: "pickup", label: tr("Pickup"), options: pickupOptions },
        ]}
      />
      {!matches.length && (
        <EmptyState
          title={tr("No matching rentals")}
          action={
            <button
              type="button"
              className={buttonVariants({ variant: "outline" })}
              onClick={() => {
                setSearch("");
                setFilters({});
              }}
            >
              {tr("Clear search and filters")}
            </button>
          }
        />
      )}
      {matches.map((b) => (
        <Link key={b.id} href={`/account/bookings/${b.id}`} className="block">
          <Card className="transition-shadow hover:shadow-md">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">
                  {b.car.make} {b.car.model} {b.car.year}
                </p>
                <p className="text-sm text-muted-foreground">
                  {b.agency.name} · {formatIsoDate(b.period.start, tr.language)} →{" "}
                  {formatIsoDate(b.period.end, tr.language)}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-semibold">
                  {formatMoneyCents(b.pricing.totalCents, b.pricing.currency)}
                </span>
                <BookingStateBadge state={b.state} />
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}
