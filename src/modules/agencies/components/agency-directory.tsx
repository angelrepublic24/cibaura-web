"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import {
  useAgencyDirectory,
  useAvailableCities,
} from "@/modules/agencies/hooks/agencies.hook";
import type {
  AgencyDirectoryFilters,
  AgencyDirectorySort,
} from "@/modules/agencies/types/agencies.types";
import { agencyDirectoryFiltersToSearchParams } from "@/modules/agencies/helpers/agencies-filters.helper";
import { AgencyPublicCard } from "@/modules/agencies/components/agency-public-card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { MarketplaceFilters } from "@/shared/components/marketplace-filters";
import { SearchModeToggle } from "@/shared/components/search-mode-toggle";
import { Button } from "@/shared/components/ui/button";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";

/**
 * Public agency directory. Same faceted shell as the car search — a left filter
 * panel + a results grid + pagination, with the URL as the single source of
 * truth (router.replace on every change; the TanStack key derives from filters).
 */
const SORTS: { value: AgencyDirectorySort; label: string }[] = [
  { value: "top_rated", label: "Top rated" },
  { value: "most_reviews", label: "Most reviews" },
  { value: "name", label: "Name (A–Z)" },
];

export function AgencyDirectory({
  filters,
}: {
  filters: AgencyDirectoryFilters;
}) {
  const tr = useTranslate();
  const router = useRouter();
  const [draft, setDraft] = useState<AgencyDirectoryFilters>({});

  const citiesQuery = useAvailableCities();
  const query = useAgencyDirectory(filters);

  function apply(next: AgencyDirectoryFilters) {
    const qs = agencyDirectoryFiltersToSearchParams({
      ...next,
      page: undefined,
    }).toString();
    router.replace(`/agencies${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  function goToPage(page: number) {
    const qs = agencyDirectoryFiltersToSearchParams({
      ...filters,
      page,
    }).toString();
    router.replace(`/agencies${qs ? `?${qs}` : ""}`);
  }

  const agencies = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const page = filters.page ?? 1;
  const pageSize = query.data?.pageSize ?? 24;
  const hasNext = page * pageSize < total;
  const activeCount = (filters.city ? 1 : 0) + (filters.sort ? 1 : 0);

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {tr("Directory")}
          </p>
          <h1 className="font-display mt-1 text-3xl text-foreground">
            {tr("Agencies")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr("Browse verified rental agencies and private hosts by city and rating.")}
          </p>
        </div>
        {query.data ? (
          <p className="text-sm text-muted-foreground">
            {tr(total === 1 ? "{0} agency" : "{0} agencies", total)}
          </p>
        ) : null}
      </header>

      <div className="marketplace-sidebar-layout mt-6">
        <aside className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 lg:block lg:space-y-4">
          <div className="hidden lg:block">
            <SearchModeToggle mode="agencies" city={filters.city} />
          </div>
          <form
            role="search"
            key={filters.q ?? ""}
            className="flex min-h-12 min-w-0 items-center rounded-2xl border border-border bg-surface focus-within:ring-2 focus-within:ring-primary"
            onSubmit={(event) => {
              event.preventDefault();
              const q = String(
                new FormData(event.currentTarget).get("q") ?? "",
              ).trim();
              apply({ ...filters, q: q || undefined });
            }}
          >
            <input
              name="q"
              aria-label={tr("Search agencies by name")}
              placeholder={tr("Agency name")}
              maxLength={80}
              enterKeyHint="search"
              autoComplete="off"
              defaultValue={filters.q}
              className="min-h-11 min-w-0 flex-1 bg-transparent pl-3 text-base outline-none"
            />
            {filters.q && (
              <button
                type="button"
                aria-label={tr("Clear agency search")}
                onClick={() => apply({ ...filters, q: undefined })}
                className="grid size-10 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            )}
            <button
              aria-label={tr("Search agencies")}
              type="submit"
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-2xl text-primary hover:bg-muted"
            >
              <Search className="size-5" aria-hidden />
            </button>
          </form>
          <MarketplaceFilters
            count={activeCount}
            onOpen={() => setDraft(filters)}
          >
            {(close, mobile) => {
              const selected = mobile ? draft : filters;
              const update = mobile ? setDraft : apply;
              const count = Number(!!selected.city) + Number(!!selected.sort);
              return (
                <>
                  <div className="overflow-hidden rounded-[var(--radius)] border border-border bg-surface shadow-sm max-lg:rounded-none max-lg:border-none max-lg:shadow-none lg:sticky lg:top-24">
                    <div className="hidden lg:flex items-center justify-between border-b border-border px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                        <h2 className="text-sm font-semibold text-foreground">
                          {tr("Filters")}
                        </h2>
                        {count > 0 ? (
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                            {count}
                          </span>
                        ) : null}
                      </div>
                      {count > 0 ? (
                        <button
                          type="button"
                          onClick={() => update({ q: filters.q })}
                          className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                        >
                          {tr("Clear all")}
                        </button>
                      ) : null}
                    </div>

                    <div className="space-y-6 p-5">
                      <div className="space-y-4">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          {tr("Location")}
                        </p>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="dir-city"
                            className="text-xs text-muted-foreground"
                          >
                            {tr("City")}
                          </Label>
                          <Select
                            id="dir-city"
                            value={selected.city ?? ""}
                            onChange={(e) =>
                              update({
                                ...selected,
                                city: e.target.value || undefined,
                              })
                            }
                          >
                            <option value="">{tr("All cities")}</option>
                            {/* Keep a URL city selectable even if it has no availability
                        now, so the dropdown never mislabels the active filter. */}
                            {selected.city &&
                            !(citiesQuery.data ?? []).some(
                              (c) => c.slug === selected.city,
                            ) ? (
                              <option
                                value={selected.city}
                                className="capitalize"
                              >
                                {selected.city.replace(/-/g, " ")}
                              </option>
                            ) : null}
                            {(citiesQuery.data ?? []).map((c) => (
                              <option key={c.id} value={c.slug}>
                                {c.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>

                      <div className="h-px bg-border" />

                      <div className="space-y-4">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          {tr("Sort")}
                        </p>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="dir-sort"
                            className="text-xs text-muted-foreground"
                          >
                            {tr("Order by")}
                          </Label>
                          <Select
                            id="dir-sort"
                            value={selected.sort ?? ""}
                            onChange={(e) =>
                              update({
                                ...selected,
                                sort: (e.target.value || undefined) as
                                  | AgencyDirectorySort
                                  | undefined,
                              })
                            }
                          >
                            <option value="">{tr("Recommended")}</option>
                            {SORTS.map((s) => (
                              <option key={s.value} value={s.value}>
                                {tr(s.label)}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 border-t border-border p-4 lg:hidden">
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => setDraft({ q: filters.q })}
                    >
                      {tr("Reset")}
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        apply(draft);
                        close();
                      }}
                      className="min-h-12 flex-1"
                    >
                      {tr("Apply filters")}
                    </Button>
                  </div>
                </>
              );
            }}
          </MarketplaceFilters>
        </aside>

        <section>
          {query.isLoading ? (
            <LoadingState label={tr("Loading agencies…")} className="py-16" />
          ) : query.isError ? (
            <ErrorState
              title={tr("Could not load agencies")}
              message={(query.error as Error).message}
              onRetry={() => query.refetch()}
            />
          ) : agencies.length === 0 ? (
            <EmptyState
              title={
                filters.q ? tr("No matching agencies") : tr("No agencies here yet")
              }
              description={
                filters.q
                  ? tr("Try another name or change the city.")
                  : tr("Try another city or check back soon.")
              }
              className="py-16"
              action={
                activeCount > 0 || filters.q ? (
                  <Button variant="outline" onClick={() => apply({})}>
                    {tr("Clear filters")}
                  </Button>
                ) : page > 1 ? (
                  // An out-of-range page (a stale/shared ?page=N, or inventory
                  // that shrank) renders empty with the pager hidden — give a
                  // way back to the first page instead of a dead end.
                  <Button variant="outline" onClick={() => apply({})}>
                    {tr("Back to first page")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="marketplace-card-grid auto-rows-fr">
                {agencies.map((a) => (
                  <AgencyPublicCard key={a.id} agency={a} />
                ))}
              </div>

              {(page > 1 || hasNext) && (
                <div className="mt-8 flex items-center justify-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => goToPage(page - 1)}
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
                    onClick={() => goToPage(page + 1)}
                  >
                    {tr("Next")}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
