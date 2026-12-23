"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import Image from "next/image";
import { isOptimizableImage } from "@/shared/config/media";
import { useRouter } from "next/navigation";
import { BadgeCheck, Building2, CarFront, Check, Clock, MapPin } from "lucide-react";
import { useAgencyCars, useAgencyProfile, useAgencyReviews } from "@/modules/agencies/hooks/agencies.hook";
import type { AgencyCarsFilters, AgencyCarsSort, AgencyPublicProfile, Review } from "@/modules/agencies/types/agencies.types";
import { agencyCarFiltersToSearchParams } from "@/modules/agencies/helpers/agencies-filters.helper";
import { PrivateHostBadge } from "@/modules/agencies/components/private-host-badge";
import { AgencyCover } from "@/modules/agencies/components/agency-cover";
import { CarCard } from "@/modules/cars/components/car-card";
import { CarFiltersPanel, countCarFilters } from "@/modules/cars/components/car-filters-panel";
import { MarketplaceFilters } from "@/shared/components/marketplace-filters";
import { StarRating } from "@/shared/components/star-rating";
import { ReportAgencyButton } from "@/modules/moderation/components/report-agency-button";
import { FavoriteButton } from "@/shared/components/favorite-button";
import type {
  AgencyKind,
  AgencyVerificationStatus
} from "@/shared/types/domain";
import {
  EmptyState,
  ErrorState,
  LoadingState
} from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";
import { Skeleton } from "@/shared/components/ui/skeleton";

/**
 * Public agency storefront: header (identity + verified badge + footprint)
 * + a filter bar + the photo-forward car grid. Filters are held in the
 * URL and committed to the query; the query key is derived from
 * (slug, filters), so every change is its own cache entry.
 */
export function AgencyProfile({
  slug,
  filters
}: {
  slug: string;
  filters: AgencyCarsFilters;
}) {
  const tr = useTranslate();
  const router = useRouter();

  const profileQuery = useAgencyProfile(slug);

  // URL is the source of truth — a filter change rewrites the query string and
  // the grid's TanStack key is derived from `filters` (back/forward re-search).
  function applyFilters(next: AgencyCarsFilters, scroll = true) {
    const qs = agencyCarFiltersToSearchParams({
      ...next,
      page: undefined
    }).toString();
    router.replace(
      `/agencies/${encodeURIComponent(slug)}${qs ? `?${qs}` : ""}`,
      { scroll },
    );
  }

  function goToPage(page: number) {
    const qs = agencyCarFiltersToSearchParams({ ...filters, page }).toString();
    router.replace(`/agencies/${encodeURIComponent(slug)}?${qs}`);
  }

  if (profileQuery.isPending) {
    return <LoadingState label={tr("Loading agency…")} />;
  }
  if (profileQuery.isError) {
    return (
      <ErrorState
        title={tr("Could not load this agency")}
        message={profileQuery.error.message}
        onRetry={() => profileQuery.refetch()}
      />
    );
  }

  const agency = profileQuery.data;

  return (
    <div>
      <AgencyHeader
        name={agency.name}
        kind={agency.kind}
        description={agency.description}
        logoUrl={agency.logoUrl}
        bannerUrl={agency.bannerUrl}
        verificationStatus={agency.verificationStatus}
        cities={agency.cities}
        branches={agency.branches}
        selectedId={filters.branchId}
        onBranchChange={(branchId) => applyFilters({ ...filters, branchId }, false)}
        branchCount={agency.branchCount}
        carCount={agency.carCount}
        ratingAvg={agency.ratingAvg}
        reviewCount={agency.reviewCount}
        agencyId={agency.id}
      />

      <div className="marketplace-sidebar-layout mt-3 max-lg:gap-3! lg:mt-5">
        <aside>
          <MarketplaceFilters count={countCarFilters(filters)}>
            {(close) => (
              <CarFiltersPanel
                filters={filters}
                onApply={(next) => {
                  // Applying or clearing vehicle filters preserves location and order.
                  applyFilters({ ...next, branchId: filters.branchId, sort: filters.sort });
                  close();
                }}
              />
            )}
          </MarketplaceFilters>
        </aside>
        <section>
          <AgencyCarsGrid
            slug={slug}
            branches={agency.branches}
            filters={filters}
            onApply={applyFilters}
            onPage={goToPage}
          />
        </section>
      </div>
      <AgencyReviews slug={slug} reviewCount={agency.reviewCount} />
    </div>
  );
}

// ------------------------------------------------------------ location picker

/** A branch belongs to its own city. The separately sorted city list is not a mapping. */
function pickupLocation(branch: AgencyPublicProfile["branches"][number]) {
  const name = branch.name.trim();
  const city = branch.city?.name.trim() ?? "";
  if (!city || !name || name.localeCompare(city, undefined, { sensitivity: "base" }) === 0) {
    const title = city || name;
    return { title, subtitle: "", label: title };
  }
  return { title: name, subtitle: city, label: `${name} (${city})` };
}

function LocationPicker({
  branches,
  value,
  onChange
}: {
  branches: AgencyPublicProfile["branches"];
  value?: string;
  onChange: (branchId: string | undefined) => void;
}) {
  const tr = useTranslate();
  return (
    <div className="relative order-first w-full min-w-0 sm:order-none sm:w-64 sm:max-w-[42%]">
      <MapPin aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-primary" />
      <Label htmlFor="ap-branch" className="sr-only">
        {tr("Pickup location")}
      </Label>
      <Select
        id="ap-branch"
        className="h-11 truncate pl-9 text-base sm:h-10 sm:text-sm"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
      >
        <option value="">{tr("All locations")}</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {pickupLocation(b).label}
          </option>
        ))}
      </Select>
    </div>
  );
}

// ------------------------------------------------------------------ header

function AgencyHeader({
  name,
  kind,
  description,
  logoUrl,
  bannerUrl,
  verificationStatus,
  cities,
  branches,
  selectedId,
  onBranchChange,
  branchCount,
  carCount,
  ratingAvg,
  reviewCount,
  agencyId
}: {
  name: string;
  kind: AgencyKind;
  description: string | null;
  logoUrl: string | null;
  bannerUrl?: string | null;
  verificationStatus: AgencyVerificationStatus;
  cities: { id: string; name: string }[];
  branches: AgencyPublicProfile["branches"];
  selectedId: string | undefined;
  onBranchChange: (id: string | undefined) => void;
  branchCount: number;
  carCount: number;
  ratingAvg: number;
  reviewCount: number;
  agencyId: string;
}) {
  const tr = useTranslate();
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const individual = kind === "individual";
  const only = branches.length === 1 ? branches[0] : undefined;
  const locations = only && (!individual || !cities.length)
    ? [{ id: only.id, name: pickupLocation(only).label }]
    : cities;
  const preview = branches.slice(0, 3);
  const current = branches.find((branch) => branch.id === selectedId);
  const visible = expanded ? branches : current && !preview.includes(current)
    ? [...preview.slice(0, -1), current] : preview;
  const paired = visible.length === 2 && visible.every((branch) => !pickupLocation(branch).subtitle);
  return (
    <header className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-sm">
      <AgencyCover src={bannerUrl} variant="profile" />
      <div className="px-4 pb-4 sm:px-6 sm:pb-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-5 gap-y-3 md:grid-cols-[auto_minmax(0,1fr)_auto]">
          {/* Only the logo crosses the edge of the cover. */}
          <div className="relative -mt-3 flex size-16 items-center justify-center overflow-hidden rounded-2xl border-4 border-surface bg-surface shadow-sm ring-1 ring-border sm:-mt-5 sm:size-20 md:-mt-7 md:size-24">
            {logoUrl && logoUrl !== failedLogo ? (
              <Image
                src={logoUrl}
                unoptimized={!isOptimizableImage(logoUrl)}
                alt=""
                width={96}
                height={96}
                onError={() => setFailedLogo(logoUrl)}
                className="size-full object-contain"
              />
            ) : (
              <CarFront aria-hidden className="size-8 text-primary" />
            )}
          </div>
          <div className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:col-start-2 md:row-start-1 md:pt-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="font-display min-w-0 text-2xl text-foreground [overflow-wrap:anywhere] sm:text-3xl">
                {name}
              </h1>
              <VerificationBadge status={verificationStatus} />
              <PrivateHostBadge kind={kind} />
            </div>
            <div className="mt-2 flex">
              {reviewCount > 0 ? (
                <a
                  href="#agency-reviews"
                  className="inline-flex rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label={tr("Read {0} agency reviews, rated {1} out of 5", reviewCount, ratingAvg)}
                >
                  <StarRating rating={ratingAvg} count={reviewCount} />
                </a>
              ) : (
                <StarRating rating={ratingAvg} count={reviewCount} />
              )}
            </div>
          </div>
          <div className="col-start-2 row-start-1 flex items-center gap-2 pt-3 md:col-start-3 md:pt-4">
            <FavoriteButton agencyId={agencyId} className="size-10" />
            {/* Visible to guests too — see `ReportAgencyButton`. */}
            <ReportAgencyButton agencyId={agencyId} agencyName={name} className="size-10" />
          </div>
        </div>

        {description ? (
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            {description}
          </p>
        ) : null}

        {/* Footprint stats. */}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CarFront className="h-4 w-4 text-primary" />
            <span className="font-medium text-foreground">{carCount}</span>{" "}
            {carCount === 1 ? tr("car") : tr("cars")}
          </span>
          {branchCount > 1 ? (
            <span className="inline-flex items-center gap-1.5">
              <Building2 aria-hidden className="h-4 w-4 text-primary" />
              <span className="font-medium text-foreground">{branchCount}</span>{" "}
              {individual ? tr("pickup locations") : tr("branches")}
            </span>
          ) : null}
          {branches.length <= 1 && locations.map((location) => (
            <span key={location.id} className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin className="h-4 w-4 shrink-0 text-primary" />
              <span className="[overflow-wrap:anywhere]">{location.name}</span>
            </span>
          ))}
        </div>
        {branches.length > 1 && (
          <div role="group" aria-label={tr("Pickup location")} className={`mt-3 grid min-w-0 gap-2 sm:flex sm:flex-wrap ${paired ? "grid-cols-2" : "grid-cols-1"}`}>
            {visible.map((branch) => {
              const { title, subtitle, label } = pickupLocation(branch);
              const selected = selectedId === branch.id;
              return (
                <button
                  key={branch.id}
                  type="button"
                  aria-label={label}
                  aria-pressed={selected}
                  onClick={() => onBranchChange(selected ? undefined : branch.id)}
                  className={`inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2 py-2 text-left text-sm transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:min-w-48 sm:max-w-full sm:gap-2.5 sm:px-3 ${selected ? "border-primary bg-primary/5 text-primary" : "border-border bg-surface text-foreground"}`}
                >
                  {selected && paired ? (
                    <Check aria-hidden className="size-4 shrink-0 text-primary sm:hidden" />
                  ) : null}
                  <MapPin aria-hidden className={`size-4 shrink-0 text-primary ${selected && paired ? "hidden sm:block" : ""}`} />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="block font-semibold">{title}</span>
                    {subtitle && <span className="block text-xs text-muted-foreground">{subtitle}</span>}
                  </span>
                  <span aria-hidden className={`size-4 shrink-0 items-center justify-center rounded-full border ${paired ? "hidden sm:flex" : "flex"} ${selected ? "border-primary bg-primary text-white" : "border-border-strong"}`}>
                    {selected && <Check className="size-3" />}
                  </span>
                </button>
              );
            })}
            {branches.length > preview.length && (
              <Button type="button" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? tr("Show less") : tr("Show more")}
              </Button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

function VerificationBadge({ status }: { status: AgencyVerificationStatus }) {
  const tr = useTranslate();
  if (status === "verified") {
    return (
      <Badge variant="success">
        <BadgeCheck className="h-3.5 w-3.5" />
        {tr("Verified agency")}
      </Badge>
    );
  }
  if (status === "pending") {
    return (
      <Badge variant="warning">
        <Clock className="h-3.5 w-3.5" />
        {tr("Pending verification")}
      </Badge>
    );
  }
  return <Badge variant="secondary">{tr("Unverified")}</Badge>;
}

// -------------------------------------------------------------- filter bar

const SORTS: { value: AgencyCarsSort; label: string }[] = [
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "year_desc", label: "Newest first" },
];

// --------------------------------------------------------------- cars grid

function AgencyCarsGrid({
  slug,
  branches,
  filters,
  onApply,
  onPage
}: {
  slug: string;
  branches: AgencyPublicProfile["branches"];
  filters: AgencyCarsFilters;
  onApply: (next: AgencyCarsFilters) => void;
  onPage: (page: number) => void;
}) {
  const tr = useTranslate();
  const query = useAgencyCars(slug, filters);

  const total = query.data?.total ?? 0;
  const page = filters.page ?? 1;
  const pageSize = query.data?.pageSize ?? 12;
  const hasNext = page * pageSize < total;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-4">
        <p className="mr-auto shrink-0 text-sm text-muted-foreground">
          {query.data ? (
            <>
              <span className="font-medium text-foreground">{total}</span>{" "}
              {total === 1 ? tr("car") : tr("cars")}
            </>
          ) : (
            tr("Cars")
          )}
        </p>
        {branches.length > 1 ? (
          <LocationPicker
            branches={branches}
            value={filters.branchId}
            onChange={(branchId) => onApply({ ...filters, branchId })}
          />
        ) : null}
        <div className="flex min-w-0 items-center gap-2">
          <Label htmlFor="af-sort" className="sr-only normal-case sm:not-sr-only">
            {tr("Sort")}
          </Label>
          <Select
            id="af-sort"
            className="h-11 w-auto min-w-0 max-w-[60vw] truncate text-base sm:h-10 sm:max-w-52 sm:text-sm"
            value={filters.sort ?? ""}
            onChange={(e) =>
              onApply({
                ...filters,
                sort: (e.target.value || undefined) as
                  AgencyCarsSort | undefined,
                page: undefined
              })
            }
          >
            <option value="">{tr("Recommended")}</option>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {query.isLoading ? (
        <div className="marketplace-card-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-[var(--radius)] border border-border bg-surface shadow-sm"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-3 p-4">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-6 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          title={tr("Could not load cars")}
          message={query.error.message}
          onRetry={() => query.refetch()}
        />
      ) : (query.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title={tr("No cars match these filters")}
          description={tr("Try clearing some filters to see this agency's full fleet.")}
          action={
            <Button variant="outline" onClick={() => onApply({})}>
              {tr("Clear filters")}
            </Button>
          }
        />
      ) : (
        <>
          <div className="marketplace-card-grid">
            {(query.data?.items ?? []).map((car) => (
              <CarCard
                key={car.id}
                car={car}
                href={`/agencies/${slug}/cars/${car.id}`}
              />
            ))}
          </div>

          {(page > 1 || hasNext) && (
            <div className="mt-8 flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => onPage(page - 1)}
              >
                {tr("Previous")}
              </Button>
              <span className="text-sm text-muted-foreground">{tr("Page")}{" "}{page}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={!hasNext}
                onClick={() => onPage(page + 1)}
              >
                {tr("Next")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ----------------------------------------------------------------- reviews

export function AgencyReviews({
  slug,
  reviewCount
}: {
  slug: string;
  reviewCount: number;
}) {
  const tr = useTranslate();
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);

  const query = useAgencyReviews(slug, page);

  // No reviews at all: skip the whole section rather than show an empty shell.
  if (reviewCount === 0 && !query.isLoading) {
    return null;
  }

  const total = query.data?.total ?? reviewCount;
  const pageSize = query.data?.pageSize ?? 10;
  const hasNext = page * pageSize < total;

  return (
    <section
      id="agency-reviews"
      tabIndex={-1}
      className="mt-8 scroll-mt-24 border-t border-border pt-8"
    >
      <h2 className="font-display text-2xl text-foreground">
        {tr("Reviews")}
        {total > 0 ? (
          <span className="ml-2 text-base font-normal text-muted-foreground">
            ({total})
          </span>
        ) : null}
      </h2>

      <div className="mt-5">
        {query.isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="rounded-[var(--radius)] border border-border bg-surface p-4 shadow-sm"
              >
                <Skeleton className="h-4 w-32" />
                <Skeleton className="mt-3 h-4 w-full" />
                <Skeleton className="mt-2 h-4 w-2/3" />
              </div>
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState
            title={tr("Could not load reviews")}
            message={query.error.message}
            onRetry={() => query.refetch()}
          />
        ) : (query.data?.items.length ?? 0) === 0 ? (
          <p className="text-sm text-muted-foreground">{tr("No reviews yet.")}</p>
        ) : (
          <>
            <ul className="space-y-4">
              {(expanded
                ? (query.data?.items ?? [])
                : (query.data?.items ?? []).slice(0, 3)
              ).map((review) => (
                <ReviewCard key={review.id} review={review} />
              ))}
            </ul>

            {!expanded && total > 3 ? (
              <div className="mt-5 flex justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setExpanded(true)}
                >
                  {tr("See all")}{" "}{total}{" "}{tr("reviews")}
                </Button>
              </div>
            ) : null}

            {expanded && (page > 1 || hasNext) && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  {tr("Previous")}
                </Button>
                <span className="text-sm text-muted-foreground">
                  {tr("Page")}{" "}{page}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!hasNext}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {tr("Next")}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function ReviewCard({ review }: { review: Review }) {
  const date = new Date(review.createdAt).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
  return (
    <li className="rounded-[var(--radius)] border border-border bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">
            {review.reviewerName}
          </span>
          <StarRating rating={review.rating} showValue={false} size={14} />
        </div>
        <span className="text-xs text-muted-foreground">{date}</span>
      </div>
      {review.comment ? (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {review.comment}
        </p>
      ) : null}
    </li>
  );
}
