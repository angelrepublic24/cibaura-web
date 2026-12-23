"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useSearchParams } from "next/navigation";
import { BookingCover } from "@/modules/agency/components/workspace";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useAgencyRequests } from "@/modules/agency/hooks/agency.hook";
import type { AgencyRequest } from "@/modules/agency/types/agency.types";
import { BookingLifecycleActions } from "@/modules/agency/components/booking-lifecycle-actions";
import { PermissionGate } from "@/modules/agency/components/permission-gate";
import { identityAvailable } from "@/modules/agency/components/renter-identity-card";
import { RequestDeadline } from "@/modules/agency/components/request-deadline";
import { RenterProfileButton } from "@/modules/agency/components/renter-profile-button";
import { BOOKING_STATES, type BookingState } from "@/shared/types/domain";
import { BookingStateBadge } from "@/shared/components/booking-state-badge";
import { formatMoneyCents } from "@/shared/utils/money";
import { formatIsoDate } from "@/shared/utils/dates";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { SearchFilters } from "@/shared/components/search-filters";
import {
  matchesSearch,
  choices,
  pickupOptions,
} from "@/shared/utils/search-filters";
import { useWorkQueue } from "@/modules/agency/hooks/workspace";

/** Empty-inbox copy per state filter — what WOULD be listed, not a generic line. */
const EMPTY_COPY: Record<BookingState, { title: string; description: string }> =
  {
    requested: {
      title: "No pending requests",
      description:
        "New booking requests from customers appear here for you to accept or reject before they expire.",
    },
    accepted: {
      title: "No upcoming rentals",
      description:
        "Accepted bookings waiting for the customer to pick up the car will appear here.",
    },
    active: {
      title: "No active rentals",
      description:
        "Bookings whose car is currently out with the customer will appear here.",
    },
    returned: {
      title: "No rentals awaiting settlement",
      description:
        "Cars marked as returned show up here until their payout is settled to your wallet.",
    },
    settled: {
      title: "No settled bookings yet",
      description:
        "Completed rentals whose earnings were released to your wallet will appear here.",
    },
    rejected: {
      title: "No rejected requests",
      description:
        "Requests you declined will appear here with the reason given.",
    },
    expired: {
      title: "No expired requests",
      description:
        "Requests that were not answered before their deadline will appear here.",
    },
    cancelled: {
      title: "No cancelled bookings",
      description:
        "Bookings cancelled by you, the customer or the platform will appear here.",
    },
  };

/**
 * /agency/requests — the booking inbox (`bookings:read`). Defaults to
 * `requested` (pending accept/reject; each pending row shows its auto-expiry
 * countdown). Later states link to the booking detail, where pickup,
 * return and settlement run through the inspection and settlement cards
 * (the shared <BookingLifecycleActions/> keeps accept / reject / cancel).
 * Accepting runs the server-side transaction that inserts the occupancy row
 * + captures payment atomically (it can come back rejected as
 * `no_longer_available` — the server owns that).
 */
export default function AgencyRequestsPage() {
  const tr = useTranslate();
  return (
    <PermissionGate permission="bookings:read">
      <Suspense fallback={<LoadingState label={tr("Loading requests…")} />}>
        <FilteredInbox />
      </Suspense>
    </PermissionGate>
  );
}

function FilteredInbox() {
  const requested = useSearchParams().get("state");
  const initial = BOOKING_STATES.find((s) => s === requested) ?? "requested";
  return <RequestsInbox key={initial} initial={initial} />;
}

function RequestsInbox({ initial }: { initial: BookingState }) {
  const tr = useTranslate();
  const [state, setState] = useState<BookingState>(initial);
  const [page, setPage] = useState(1);
  const history = state === "returned" || state === "settled";

  const [search, setSearch] = useState("");
  const [pickup, setPickup] = useState("");
  const filtering = Boolean(search.trim() || pickup);
  const paged = useAgencyRequests({ state, page }, !filtering);
  const queue = useWorkQueue(state, filtering);
  const query = filtering ? queue : paged;
  const matches = filtering
    ? queue.data?.filter(
        (b) =>
          (!pickup || b.pickup.type === pickup) &&
          matchesSearch(search, [
            b.customer?.name,
            b.car.make,
            b.car.model,
            b.branch.name,
            b.id,
          ]),
      )
    : undefined;
  const pageSize = paged.data?.pageSize ?? 20;
  const hasNext =
    page * pageSize <
    (filtering ? (matches?.length ?? 0) : (paged.data?.total ?? 0));
  const rows = filtering
    ? (matches ?? []).slice((page - 1) * pageSize, page * pageSize)
    : (paged.data?.items ?? []);
  const itemCount = rows.length;
  useEffect(() => {
    if (query.isSuccess && itemCount === 0 && page > 1) setPage(1);
  }, [query.isSuccess, itemCount, page]);

  return (
    <div>
      <h1 className="text-3xl">{tr("Booking requests")}</h1>
      <div className="mt-5 space-y-4">
        <SearchFilters
          label={tr("Search bookings")}
          title={tr("Booking filters")}
          placeholder={tr("Customer or car")}
          search={search}
          onSearch={(text) => {
            setSearch(text);
            setPage(1);
          }}
          filters={{ status: state, pickup }}
          fields={[
            {
              key: "status",
              label: tr("Booking status"),
              options: choices(BOOKING_STATES),
              defaultValue: "requested",
            },
            { key: "pickup", label: tr("Pickup"), options: pickupOptions },
          ]}
          onApply={(values) => {
            setState(
              BOOKING_STATES.find((s) => s === values.status) ?? "requested",
            );
            setPickup(values.pickup ?? "");
            setPage(1);
          }}
        />
        <div className="grid max-w-lg grid-cols-4 gap-1 rounded-2xl border border-border bg-muted p-1">
          {(["requested", "accepted", "active", "returned"] as const).map((tab, i) => (
            <button
              type="button"
              key={tab}
              aria-pressed={tab === "returned" ? history : state === tab}
              className="min-h-11 cursor-pointer rounded-xl text-xs font-semibold text-muted-foreground aria-pressed:bg-surface aria-pressed:text-primary aria-pressed:shadow-sm sm:text-sm"
              onClick={() => {
                setState(tab);
                setPage(1);
              }}
            >
              {tr(["New", "Upcoming", "In progress", "History"][i])}
            </button>
          ))}
        </div>
        {history && (
          <div className="flex flex-wrap gap-2">
            {(["returned", "settled"] as const).map((status) => (
              <button
                type="button"
                key={status}
                aria-pressed={status === state}
                className="min-h-10 cursor-pointer rounded-full border border-border bg-surface px-3 text-xs font-semibold aria-pressed:border-primary aria-pressed:text-primary sm:text-sm"
                onClick={() => { setState(status); setPage(1); }}
              >
                {status === "returned" ? tr("Returned rentals") : tr("Settled rentals")}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-5">
        {query.isLoading ? (
          <LoadingState label={tr("Loading requests…")} />
        ) : query.isError ? (
          <ErrorState
            title={tr("Could not load requests")}
            message={query.error.message}
            onRetry={() => query.refetch()}
          />
        ) : !rows.length && filtering ? (
          <EmptyState
            title={tr("No matching bookings")}
            description={tr("Try another customer, car or pickup type.")}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setPickup("");
                  setPage(1);
                }}
              >
                {tr("Clear search and pickup")}
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title={tr(EMPTY_COPY[state].title)}
            description={tr(EMPTY_COPY[state].description)}
          />
        ) : (
          <>
            <div className="space-y-3">
              {rows.map((b) => (
                <RequestRow key={b.id} booking={b} />
              ))}
            </div>

            <div className="mt-6 flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {tr("Previous")}
              </Button>
              <span className="text-sm text-muted-foreground">{tr("Page")}{" "}{page}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={!hasNext}
                onClick={() => setPage((p) => p + 1)}
              >
                {tr("Next")}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function RequestRow({ booking }: { booking: AgencyRequest }) {
  const tr = useTranslate();
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BookingCover
            car={booking.car}
            className="h-24 w-32 sm:h-28 sm:w-40"
          />
          <div className="min-w-0 flex-1 basis-56 break-words">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/agency/requests/${booking.id}`}
                className="font-bold tracking-tight hover:underline"
              >
                {booking.car.make} {booking.car.model} {booking.car.year}
              </Link>
              <RequestDeadline expiresAt={booking.expiresAt} />
            </div>
            <p className="text-sm text-muted-foreground">
              {formatIsoDate(booking.period.start, tr.language)} →{" "}
              {formatIsoDate(booking.period.end, tr.language)} ·{" "}
              {booking.pickup.type === "delivery"
                ? tr("Delivery: {0}", booking.pickup.deliveryZoneName ?? "zone")
                : tr("Branch pickup") + " · " + booking.branch.name}
            </p>
            {booking.customer ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
                <span className="font-medium text-foreground">
                  {booking.customer.name}
                </span>
                {booking.customer.phone ? (
                  <a
                    href={`tel:${booking.customer.phone}`}
                    className="text-primary hover:underline"
                  >
                    {booking.customer.phone}
                  </a>
                ) : null}
                {booking.customer.email ? (
                  <a
                    href={`mailto:${booking.customer.email}`}
                    className="text-primary hover:underline"
                  >
                    {booking.customer.email}
                  </a>
                ) : null}
                {/* Pending requests are outside the ADR-0011 window, so the
                    server omits both — say so instead of dropping the line. */}
                {!booking.customer.phone && !booking.customer.email ? (
                  <span className="text-muted-foreground">
                    {identityAvailable(booking.state)
                      ? tr("No contact details on file.")
                      : tr("Contact details are shared from acceptance until the car is returned.")}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-4">
            <span className="font-semibold">
              {formatMoneyCents(
                booking.pricing.totalCents,
                booking.pricing.currency,
              )}
            </span>
            <BookingStateBadge state={booking.state} />
          </div>
        </div>

        {booking.customer && booking.renterReputation && (
          <RenterProfileButton bookingId={booking.id} name={booking.customer.name} summary={booking.renterReputation} />
        )}
        <BookingLifecycleActions booking={booking} surface="inbox" />
      </CardContent>
    </Card>
  );
}
