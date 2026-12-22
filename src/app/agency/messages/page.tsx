"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { SearchFilters } from "@/shared/components/search-filters";
import {
  choices,
  matchesSearch,
  type FilterValues,
  pickupOptions,
} from "@/shared/utils/search-filters";
import { useState, useEffect } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, MessagesSquare } from "lucide-react";
import { useAgencySession } from "@/modules/agency/hooks/agency.hook";
import { agencyService } from "@/modules/agency/services/agency.service";
import { inWorkspace } from "@/modules/agency/helpers/workspace";
import type { AgencyRequest } from "@/modules/agency/types/agency.types";
import { PermissionGate } from "@/modules/agency/components/permission-gate";
import { ChatPanel } from "@/modules/bookings/components/chat-panel";
import { BOOKING_STATES, type BookingState } from "@/shared/types/domain";
import {
  EmptyState,
  LoadingState,
  ErrorState,
} from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { BookingStateBadge } from "@/shared/components/booking-state-badge";
import { formatIsoDate } from "@/shared/utils/dates";
import { cn } from "@/lib/utils";

type Cursor = { state: BookingState; page: number };

// The requests API defaults to pending. Each other state has its own pagination.
async function loadThreads(cursors: Cursor[]) {
  const results = await Promise.allSettled(
    cursors.map((cursor) => agencyService.requests(cursor)),
  );
  const items: AgencyRequest[] = [];
  const next: Cursor[] = [];
  let partial = false;
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      partial = true;
      return;
    }
    const { page, pageSize, total } = r.value;
    items.push(...r.value.items);
    const cursor = cursors[i];
    if (cursor && page * pageSize < total)
      next.push({ state: cursor.state, page: page + 1 });
  });
  if (results.every((r) => r.status === "rejected"))
    throw new Error("Conversations are unavailable");
  return { items, next, partial };
}

export default function AgencyMessages() {
  return (
    <PermissionGate permission="bookings:read">
      <Conversations />
    </PermissionGate>
  );
}

function Conversations() {
  const tr = useTranslate();
  const session = useAgencySession();
  const context = session.data;
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<FilterValues>({});
  const filtering = Boolean(search.trim() || filters.state || filters.pickup);
  const [selected, setSelected] = useState<string | null>(null);
  const query = useInfiniteQuery({
    queryKey: [
      "agency",
      "requests",
      "conversations",
      context?.agency.id,
      context?.membership.branchScope,
    ],
    queryFn: ({ pageParam }) => loadThreads(pageParam),
    initialPageParam: BOOKING_STATES.map((state) => ({ state, page: 1 })),
    getNextPageParam: (page) => (page.next.length ? page.next : undefined),
    enabled: !!context?.membership.permissions.includes("bookings:read"),
  });
  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (filtering && hasNextPage && !isFetching && !isError)
      void fetchNextPage();
  }, [
    filtering,
    hasNextPage,
    isFetching,
    isError,
    fetchNextPage,
    query.data?.pages.length,
  ]);
  if (query.isPending || !context)
    return <LoadingState label={tr("Loading conversations…")} />;
  if (query.isError && !query.data)
    return (
      <ErrorState
        title={tr("Could not load conversations")}
        onRetry={() => query.refetch()}
      />
    );
  const rows = inWorkspace(
    query.data.pages.flatMap((page) => page.items),
    context.agency.id,
    context.membership.branchScope,
  );
  const bookings = Array.from(new Map(rows.map((b) => [b.id, b])).values())
    .filter(
      (b) =>
        (!filters.state || b.state === filters.state) &&
        (!filters.pickup || filters.pickup === b.pickup.type) &&
        matchesSearch(search, [
          b.customer?.name,
          b.car.make,
          b.car.model,
          b.branch.name,
        ]),
    )
    .sort((a, b) =>
      b.timestamps.updatedAt.localeCompare(a.timestamps.updatedAt),
    );
  const current = bookings.find((b) => b.id === selected);
  return (
    <div className="space-y-5">
      <h1 className="text-3xl">{tr("Messages")}</h1>
      <div className={current ? "hidden lg:block" : ""}>
        <SearchFilters
          label={tr("Search conversations")}
          placeholder={tr("Customer or car")}
          title={tr("Message filters")}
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
      </div>
      {query.isError || query.data.pages.some((page) => page.partial) ? (
        <div role="alert" className="text-sm text-warning">
          {tr("Some bookings could not be loaded.")}{" "}
          <button className="underline" onClick={() => query.refetch()}>
            {tr("Try again")}
          </button>
        </div>
      ) : null}
      {!bookings.length && filtering && !query.hasNextPage ? (
        <EmptyState
          title={tr("No matching conversations")}
          description={tr("Try another search or clear the filters.")}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setFilters({});
              }}
            >
              {tr("Clear search and filters")}
            </Button>
          }
        />
      ) : !bookings.length && !query.hasNextPage ? (
        <EmptyState
          title={tr("No bookings yet")}
          description={tr("Customer conversations appear here once they request a car.")}
        />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,2fr)_3fr]">
          <div className={cn("space-y-2", current && "hidden lg:block")}>
            {bookings.map((b) => (
              <button
                key={b.id}
                onClick={() => setSelected(b.id)}
                aria-pressed={b.id === current?.id}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-2xl border bg-surface p-4 text-left hover:border-primary/50",
                  b.id === current?.id ? "border-primary" : "border-border",
                )}
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted font-bold text-primary">
                  {(b.customer?.name || "Customer")
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part.charAt(0))
                    .join("")
                    .toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center justify-between gap-1">
                    <span className="truncate font-semibold">
                      {b.customer?.name ?? tr("Customer")}
                    </span>
                    <BookingStateBadge state={b.state} />
                  </span>
                  <span className="mt-1 block truncate text-sm text-muted-foreground">
                    {b.car.make} {b.car.model} · {formatIsoDate(b.period.start, tr.language)}
                  </span>
                </span>
              </button>
            ))}
            {query.hasNextPage && (
              <Button
                variant="outline"
                disabled={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                {tr("Load more")}
              </Button>
            )}
          </div>
          {current ? (
            <div className="space-y-3 lg:sticky lg:top-0">
              <div className="flex items-center justify-between gap-4 text-sm font-semibold text-primary">
                <button
                  className="flex items-center gap-2 lg:hidden"
                  onClick={() => setSelected(null)}
                >
                  <ArrowLeft className="size-4" />{" "}{tr("All")}
                </button>
                <Link
                  href={"/agency/requests/" + current.id}
                  className="flex items-center gap-1"
                >
                  {current.car.make} {current.car.model}{" "}{tr("· View booking")}{" "}
                  <ArrowUpRight className="size-4" />
                </Link>
              </div>
              <ChatPanel
                key={current.id}
                booking={current}
                readOnly={
                  !context.membership.permissions.includes("messages:handle")
                }
              />
            </div>
          ) : (
            <div className="hidden min-h-72 place-content-center gap-3 rounded-2xl border border-border bg-surface p-6 text-center text-sm text-muted-foreground lg:grid">
              <MessagesSquare className="mx-auto size-8 text-primary" />
              {tr("Choose a booking to read its messages.")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
