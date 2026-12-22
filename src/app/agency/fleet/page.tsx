"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect, useState } from "react";

import Link from "next/link";
import { ImagePlus, Settings2 } from "lucide-react";
import {
  useAgencyBranches,
  useAgencySession,
  useFleetPages,
} from "@/modules/agency/hooks/agency.hook";
import {
  storefrontBlockers,
  type StorefrontBlocker,
} from "@/modules/agency/helpers/agency.helper";
import { CarDocumentStatusBadge } from "@/modules/agency/components/car-registration-document";
import { PermissionGate } from "@/modules/agency/components/permission-gate";
import { usePermission } from "@/modules/agency/hooks/agency.hook";
import { carPhoto } from "@/modules/cars/helpers/cars.helper";
import { CarPhotoPlaceholder } from "@/modules/cars/components/car-photo-placeholder";
import type { AgencyCar } from "@/shared/types/domain";
import { formatMoneyCents } from "@/shared/utils/money";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { SearchFilters } from "@/shared/components/search-filters";
import {
  choices,
  matchesVehicle,
  statusOptions,
  type FilterValues,
} from "@/shared/utils/search-filters";
import { CAR_CATEGORIES, TRANSMISSIONS } from "@/shared/types/domain";

const STATUS_VARIANT = {
  draft: "secondary",
  active: "success",
  paused: "warning",
} as const;

/**
 * What each storefront blocker means to the host, and what to do about it
 * (BUG-006). One line per switch that is actually off — the backend ANDs
 * three of them, so naming only the first would send a host to fix one thing
 * and come back none the wiser.
 */
const BLOCKER_COPY: Record<StorefrontBlocker, string> = {
  draft: "still a draft — publish it from Manage",
  paused: "paused — resume it from Manage",
  branch_inactive: "its branch is deactivated — reactivate it under Branches",
  agency_unverified: "your agency is not verified yet",
};

/** /agency/fleet — the agency's cars (`fleet:read`), paged under a "Load more" button. */
export default function AgencyFleetPage() {
  return (
    <PermissionGate permission="fleet:read">
      <FleetList />
    </PermissionGate>
  );
}

function FleetList() {
  const tr = useTranslate();
  const { can, branchScope } = usePermission();
  const canWrite = can("fleet:write");
  // Individual hosts need a verified registration per car — surface it here.
  const session = useAgencySession();
  const showRegistration = session.data?.agency.kind === "individual";

  const [filters, setFilters] = useState<FilterValues>({});
  const [search, setSearch] = useState("");
  const status = statusOptions.some((o) => o.value === filters.status)
    ? (filters.status as AgencyCar["status"])
    : undefined;
  const query = useFleetPages({ pageSize: 100, ...(status ? { status } : {}) });
  const loaded = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  /*
   * The branch list is read so each row can say whether ITS branch is
   * deactivated (BUG-006) — the fleet payload carries `branchId`, not the
   * branch. Reading it is unrestricted for agency members (the backend says
   * so: it feeds the car form and the staff scope picker), so this adds no
   * permission requirement to the fleet screen.
   */
  const branchesQuery = useAgencyBranches();
  const branchById = new Map(
    (branchesQuery.data ?? []).map((branch) => [branch.id, branch]),
  );

  const branches = (branchesQuery.data ?? []).filter(
    (b) => branchScope?.mode === "all" || branchScope?.branchIds.includes(b.id),
  );
  const fields = [
    { key: "status", label: tr("Status"), options: statusOptions },
    ...(branches.length
      ? [
          {
            key: "branch",
            label: tr("Branch"),
            preserveOptionLabels: true,
            options: branches.map((b) => ({ value: b.id, label: b.name })),
          },
        ]
      : []),
    {
      key: "category",
      label: tr("Category"),
      options: choices(CAR_CATEGORIES).map((o) =>
        o.value === "suv" ? { ...o, label: "SUV" } : o.value === "pickup" ? { ...o, label: tr("Pickup truck") } : o,
      ),
    },
    {
      key: "transmission",
      label: tr("Transmission"),
      options: choices(TRANSMISSIONS),
    },
  ];
  const filtering = Boolean(
    search.trim() || Object.values(filters).some(Boolean),
  );
  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  // A search includes cars beyond the loaded pages. Browsing remains paged.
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
  const cars = loaded.filter((car) => matchesVehicle(car, search, filters));
  const searching = filtering && hasNextPage && !isError;

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl">{tr("My fleet")}</h1>
        {canWrite ? (
          <Link href="/agency/fleet/new" className={buttonVariants({})}>
            {tr("Add car")}
          </Link>
        ) : null}
      </div>

      {(loaded.length > 0 || filtering) && (
        <div className="mt-5">
          <SearchFilters
            label={tr("Find a car")}
            placeholder={tr("Car or plate")}
            title={tr("Fleet filters")}
            search={search}
            onSearch={setSearch}
            fields={fields}
            filters={filters}
            onApply={setFilters}
          />
          <p
            role="status"
            className="mt-4 text-sm font-medium text-muted-foreground"
          >
            {searching
              ? tr("Searching all cars…")
              : query.hasNextPage
                ? tr(cars.length === 1 ? "{0} car loaded" : "{0} cars loaded", cars.length)
                : tr(cars.length === 1 ? "{0} car" : "{0} cars", cars.length)}
          </p>
        </div>
      )}
      <div className="mt-3">
        {query.isLoading ? (
          <LoadingState label={tr("Loading fleet…")} />
        ) : query.isError ? (
          <ErrorState
            title={tr("Could not load your fleet")}
            message={query.error.message}
            onRetry={() => query.refetch()}
          />
        ) : cars.length === 0 ? (
          searching ? (
            <LoadingState label={tr("Searching fleet…")} />
          ) : filtering ? (
            <EmptyState
              title={tr("No matching cars")}
              description={tr("Try a different search or change the filters.")}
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
          ) : (
            <EmptyState
              title={
                query.hasNextPage
                  ? tr("No cars on these pages")
                  : tr("No cars available")
              }
              description={
                query.hasNextPage
                  ? tr("Load more to find cars in your assigned branches.")
                  : tr("There are no cars available within your access.")
              }
              action={
                canWrite ? (
                  <Link href="/agency/fleet/new" className={buttonVariants({})}>
                    {tr("Add car")}
                  </Link>
                ) : undefined
              }
            />
          )
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 2xl:grid-cols-3">
              {cars.map((car) => {
                const photo = carPhoto(car);
                return (
                  <Card key={car.id} className="rounded-[1.25rem]">
                    <CardContent className="flex h-full flex-col justify-between gap-4 p-4">
                      <div className="flex min-w-0 items-center gap-3">
                        {/* Cover thumb — real photo or the branded placeholder. */}
                        <div className="relative aspect-[4/3] w-[34%] max-w-40 shrink-0 overflow-hidden rounded-2xl border border-border bg-muted">
                          <CoverThumb photo={photo} />
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/agency/fleet/${car.id}`}
                            className="block font-bold leading-tight tracking-tight hover:text-primary hover:underline"
                          >
                            {car.make?.name ?? tr("Make")}{" "}
                            {car.model?.name ?? tr("Model")} {car.year}
                          </Link>
                          <p className="mt-1 text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                            {car.plate ? `${car.plate} · ` : ""}
                            {tr(car.color)} · {tr(car.transmission)} · {car.seats}{" "}{tr("seats")}
                          </p>
                          {showRegistration ? (
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                              {tr("Registration")}
                              <CarDocumentStatusBadge
                                document={car.registration ?? null}
                              />
                            </p>
                          ) : null}
                          <StorefrontStatus
                            blockers={storefrontBlockers({
                              car,
                              branch: branchById.get(car.branchId),
                              agency: session.data?.agency,
                            })}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 max-sm:[&_a]:min-h-11 max-sm:[&_a]:flex-1">
                        <div className="flex w-full items-center justify-between gap-2 sm:order-last sm:ml-auto sm:w-auto">
                          <span className="text-sm font-semibold">
                            {tr("{0}/day", formatMoneyCents(car.hostDailyRateCents))}
                          </span>
                          <Badge
                            className="capitalize"
                            variant={STATUS_VARIANT[car.status]}
                          >
                            {tr(car.status.charAt(0).toUpperCase() + car.status.slice(1))}
                          </Badge>
                        </div>
                        <Link
                          href={`/agency/fleet/${car.id}`}
                          className={buttonVariants({
                            variant: "outline",
                            size: "sm",
                          })}
                        >
                          <Settings2 className="mr-1.5 h-4 w-4" />
                          {canWrite ? tr("Manage") : tr("View car")}
                        </Link>
                        {canWrite ? (
                          <Link
                            href={`/agency/fleet/${car.id}/photos`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                          >
                            <ImagePlus className="mr-1.5 h-4 w-4" />
                            {tr("Photos")}
                          </Link>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </>
        )}
        {!query.isLoading &&
        !query.isError &&
        !filtering &&
        query.hasNextPage ? (
          <div className="mt-6 flex flex-col items-center gap-2">
            <p className="text-sm text-muted-foreground">
              {branchScope?.mode === "all"
                ? "Showing " + cars.length + " of " + total + " cars"
                : "Showing " + cars.length + " accessible cars"}
            </p>
            {query.hasNextPage ? (
              <Button
                variant="outline"
                size="sm"
                disabled={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                {query.isFetchingNextPage ? tr("Loading…") : tr("Load more")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * WHETHER THIS CAR IS ON THE PUBLIC STOREFRONT, and why not (BUG-006).
 *
 * The reported symptom was a car present in this list and absent from the
 * agency's public page. That is the designed behaviour — this list is the
 * agency's inventory, the storefront applies three further conditions — but
 * the screen said nothing, so the only reading left was "the site lost my
 * car". Now the row answers it where the question is asked.
 */
function StorefrontStatus({ blockers }: { blockers: StorefrontBlocker[] }) {
  const tr = useTranslate();
  if (blockers.length === 0) {
    return (
      <p className="mt-1 text-xs text-success">{tr("Live on your public page")}</p>
    );
  }
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      {tr("Not on your public page:")}{" "}{blockers.map((b) => tr(BLOCKER_COPY[b])).join("; ")}
    </p>
  );
}

/**
 * Miniatura de portada con fallback. Un `<img>` plano sin `onError` dejaba un
 * recuadro roto cuando la foto existía pero fallaba al cargar (BUG-002) — solo
 * caía al placeholder cuando NO había foto. Ahora también cae al placeholder si
 * la carga falla (404, error de S3, red).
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
