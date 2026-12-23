"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { useState, useEffect } from "react";
import { ArrowDownLeft, ArrowUpRight, Inbox, ChevronRight } from "lucide-react";
import { usePermission } from "@/modules/agency/hooks/agency.hook";
import { useWorkQueue } from "@/modules/agency/hooks/workspace";
import { forDay, type WorkingState } from "@/modules/agency/helpers/workspace";
import {
  BookingCover,
  PickupPlace,
} from "@/modules/agency/components/workspace";
import { RequestDeadline } from "@/modules/agency/components/request-deadline";
import { RenterProfileButton } from "@/modules/agency/components/renter-profile-button";
import { businessTodayIso, formatIsoDate } from "@/shared/utils/dates";
import { formatMoneyCents } from "@/shared/utils/money";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { cn } from "@/lib/utils";

const queues = [
  {
    state: "requested",
    label: "New",
    title: "New requests",
    icon: Inbox,
    empty: "There are no requests waiting for a reply.",
  },
  {
    state: "accepted",
    label: "Pickups",
    title: "Today's pickups",
    icon: ArrowUpRight,
    empty: "There are no pickups scheduled for today.",
  },
  {
    state: "active",
    label: "Returns",
    title: "Today's returns",
    icon: ArrowDownLeft,
    empty: "There are no returns scheduled for today.",
  },
] as const;

export function Today({ handovers = false }: { handovers?: boolean }) {
  const tr = useTranslate();
  const { can } = usePermission();
  const [today, setToday] = useState(() => businessTodayIso());
  useEffect(() => {
    const timer = setInterval(() => setToday(businessTodayIso()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const [state, setState] = useState<WorkingState>(
    handovers ? "accepted" : "requested",
  );
  const queries = {
    requested: useWorkQueue("requested", !handovers),
    accepted: useWorkQueue("accepted"),
    active: useWorkQueue("active"),
  };
  const panels = queues
    .filter((item) => !handovers || item.state !== "requested")
    .map((item) => ({
      ...item,
      query: queries[item.state],
      rows: forDay(today, item.state, queries[item.state].data ?? []),
    }));
  const panel = panels.find((item) => item.state === state) ?? panels[0];
  if (!panel) return null;
  const { query, rows } = panel;
  return (
    <div className="min-w-0 space-y-5">
      <section className="agency-blue p-4 sm:p-6">
        <h2 className="mb-4 text-sm font-medium">
          {tr("Today,")}{" "}{formatIsoDate(today, tr.language)}
        </h2>
        <div
          className={cn(
            "grid gap-1.5 sm:gap-3",
            handovers ? "grid-cols-2" : "grid-cols-3",
          )}
        >
          {panels.map(
            ({ state: tab, label, icon: Icon, query: result, rows: list }) => (
              <button
                key={tab}
                type="button"
                aria-pressed={state === tab}
                onClick={() => setState(tab)}
                className={cn(
                  "cursor-pointer rounded-2xl border px-2 py-3 text-left transition sm:px-4",
                  state === tab
                    ? "border-cyan-200/70 bg-white/15"
                    : "border-white/15 hover:bg-white/10",
                )}
              >
                <span className="flex flex-wrap items-center gap-2 text-2xl font-bold sm:text-3xl">
                  {result.isSuccess ? list.length : "—"}{" "}
                  <Icon className="size-4 text-cyan-300 sm:size-5" />
                </span>
                <span className="mt-1 block text-xs font-medium sm:text-sm">
                  {tr(label)}
                </span>
              </button>
            ),
          )}
        </div>
      </section>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">{tr(panel.title)}</h2>
        <Link
          href={"/agency/requests?state=" + state}
          className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          {tr("View all")}{" "}<ChevronRight className="size-4" />
        </Link>
      </div>
      {query.isError ? (
        <ErrorState
          title={tr("Could not load bookings")}
          onRetry={() => query.refetch()}
        />
      ) : query.isPending ? (
        <LoadingState label={tr("Loading bookings…")} />
      ) : !rows.length ? (
        <EmptyState title={tr(panel.empty)} />
      ) : (
        <div className="space-y-3">
          {rows.map((booking) => (
            <div key={booking.id} className="space-y-3 rounded-[1.25rem] border border-border bg-surface p-4 shadow-sm hover:border-primary/40">
              <Link
                href={"/agency/requests/" + booking.id}
                className="block rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
              >
                <div className="flex items-center gap-4">
                  <BookingCover
                    car={booking.car}
                    className="h-24 w-[31%] max-w-40 sm:h-28"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-1">
                      <h3 className="font-bold tracking-tight">
                        {booking.car.make} {booking.car.model}
                      </h3>
                      <span className="text-sm font-bold">
                        {formatMoneyCents(
                          booking.pricing.totalCents,
                          booking.pricing.currency,
                        )}
                      </span>
                    </div>
                    <p className="my-1 truncate text-sm">
                      {booking.customer?.name ?? tr("Customer")}
                    </p>
                    <p className="mb-1 text-xs text-muted-foreground">
                      {formatIsoDate(booking.period.start, tr.language)} –{" "}
                      {formatIsoDate(booking.period.end, tr.language)}
                    </p>
                    {state === "requested" && (
                      <RequestDeadline expiresAt={booking.expiresAt} />
                    )}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
                  <PickupPlace booking={booking} />
                  <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                    {!can("bookings:handle")
                      ? tr("View booking")
                      : state === "accepted"
                        ? tr("Open check-in")
                        : state === "active"
                          ? tr("Open check-out")
                          : tr("View request")}
                    <ChevronRight className="size-4" />
                  </span>
                </div>
              </Link>
              {booking.customer && booking.renterReputation && (
                <RenterProfileButton bookingId={booking.id} name={booking.customer.name} summary={booking.renterReputation} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
