"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useCountries } from "@/modules/catalog/hooks/catalog.hook";
import { useState } from "react";
import { create } from "zustand";
import { useRouter } from "next/navigation";
import { CalendarDays, Search } from "lucide-react";
import { HomeDestination } from "./home-destination";
import { filtersToSearchParams } from "@/modules/cars/helpers/cars.helper";
import { CAR_CATEGORIES } from "@/shared/types/domain";
import { businessTodayIso } from "@/shared/utils/dates";
import { Button } from "@/shared/components/ui/button";
import { DateRangePicker } from "@/shared/components/date-range-picker";
import { Label } from "@/shared/components/ui/label";
import { cn } from "@/lib/utils";

// Keep only public search selections in memory during in-app navigation,
// including a round trip through sign-in. A new browser tab starts fresh.
const useHomeSearch = create(() => ({
  country: "",
  region: "",
  city: "",
  from: "",
  to: "",
  category: undefined as string | undefined,
}));

/**
 * Home search: destination country/city, optional dates and category facets.
 * Submitting navigates to /cars/[city]?from&to[&category] — the results
 * page derives its query key from those URL params.
 */
export function HeroSearch() {
  const tr = useTranslate();
  const router = useRouter();
  const [editing, setEditing] = useState<"from" | "to" | null>(null);
  const { country, region, city, from, to, category } = useHomeSearch();
  const [notice, setNotice] = useState("");
  const countriesQuery = useCountries();
  const countries = countriesQuery.data ?? [];
  const selectedCountry =
    countries.find((item) => item.code === country) ??
    (countries.length === 1 ? countries[0] : undefined);

  const hasDates = !!from && !!to && to > from && from >= businessTodayIso();
  const noDates = !from && !to;
  const canSearch = !!selectedCountry && (noDates || hasDates);

  // The ready state says what the button DOES, in the same words both times.
  // It used to split into "Browse cars" and "Check availability" depending on
  // whether dates were set, which made the primary action of the page read as
  // two different features.
  const actionLabel = !selectedCountry
    ? tr("Choose a country")
    : !noDates && !hasDates
      ? !from
        ? tr("Choose pickup date")
        : tr("Choose return date")
      : tr("Search cars");
  function closeDates() {
    setEditing(null);
    document.getElementById(`hero-${editing}`)?.focus();
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSearch) return;
    const sp = filtersToSearchParams({
      country: selectedCountry?.code,
      region: region || undefined,
      from: from || undefined,
      to: to || undefined,
      category,
    });
    const qs = sp.toString();
    router.push(
      `/cars/${encodeURIComponent(city || "all")}${qs ? `?${qs}` : ""}`,
    );
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-[20px] bg-surface p-3.5 shadow-[0_10px_38px_#1427601c,0_2px_6px_#1427600a] md:p-4"
    >
      <div className="grid grid-cols-1 items-center gap-2 md:grid-cols-[minmax(0,1.35fr)_minmax(0,2fr)_minmax(9rem,0.9fr)]">
        <HomeDestination
          country={selectedCountry?.code ?? ""}
          region={region}
          city={city}
          onSelect={(place) => {
            useHomeSearch.setState({
              country: place.country,
              region: place.region,
              city: place.city,
            });
          }}
        />
        <div className="relative min-w-0">
          <Label id="hero-dates-label" className="sr-only">
            {tr("Dates (optional)")}
          </Label>
          <div
            role="group"
            aria-labelledby="hero-dates-label"
            className={cn(
              "relative flex min-h-12 items-center bg-surface md:min-h-16 md:border-l md:border-border",
              editing && "z-50",
            )}
          >
            {(["from", "to"] as const).map((endpoint) => {
              const date = endpoint === "from" ? from : to;
              const label = endpoint === "from" ? tr("Pickup") : tr("Return");
              return (
                <button
                  key={endpoint}
                  id={`hero-${endpoint}`}
                  type="button"
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg px-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring last:border-l last:border-border last:pl-3 md:px-3 xl:gap-3 xl:px-6"
                  aria-label={`${label}: ${date ? displayDate(date) : tr("Any date")}`}
                  aria-expanded={editing === endpoint}
                  aria-controls="hero-calendar"
                  onClick={() =>
                    setEditing((current) =>
                      current === endpoint ? null : endpoint,
                    )
                  }
                >
                  <CalendarDays
                    aria-hidden
                    className="hidden size-5 shrink-0 text-primary min-[385px]:block md:hidden lg:block"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs text-muted-foreground">
                      {label}
                    </span>
                    <span className="block truncate text-sm font-semibold lg:text-base">
                      {date ? displayDate(date) : tr("Any date")}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {editing ? (
            <>
              {/* A transparent catcher on desktop, a dimmed one on phones: one
                  click anywhere outside closes the picker, without a document
                  listener to register and tear down. */}
              <div
                className="fixed inset-0 z-40 bg-foreground/20 sm:bg-transparent"
                onClick={closeDates}
                aria-hidden
              />
              <div
                id="hero-calendar"
                className={cn(
                  "z-50 border border-border bg-surface p-4 shadow-lg",
                  // Phone: a sheet from the bottom. An anchored popover does not
                  // fit a narrow screen and would cover the field being edited.
                  "fixed inset-x-0 bottom-0 rounded-t-[var(--radius-lg)]",
                  // From `sm` up: anchored under the field, out of the flow, so
                  // nothing below it moves.
                  "sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[21rem] sm:rounded-[var(--radius)]",
                )}
                onKeyDown={(event) => {
                  if (event.key === "Escape") closeDates();
                }}
              >
                <DateRangePicker
                  key={editing}
                  editing={editing}
                  value={{ from, to }}
                  minDate={businessTodayIso()}
                  locale="en-GB"
                  showAvailabilityLegend={false}
                  isDayBlocked={() => false}
                  onChange={(range) => {
                    setNotice(
                      to && !range.to
                        ? tr("Pickup updated. Choose a new return date after pickup.")
                        : "",
                    );
                    useHomeSearch.setState({ from: range.from, to: range.to });
                    closeDates();
                  }}
                />
                <div className="mt-2 flex justify-between gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setNotice("");
                      useHomeSearch.setState({ from: "", to: "" });
                      closeDates();
                    }}
                  >
                    {tr("Any dates")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={closeDates}
                  >
                    {tr("Close")}
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </div>
        <Button
          type="submit"
          disabled={!canSearch}
          className={cn(
            "min-h-12 w-full rounded-xl md:min-h-16",
            // The shared `disabled:opacity-50` fades the royal blue into a
            // washed lavender that reads as a broken brand colour rather than
            // as "not yet". A neutral grey says unavailable without dragging
            // the brand through it. Overridden here, not globally: other
            // disabled buttons in the app are not brand-coloured.
            "disabled:opacity-100 disabled:bg-muted disabled:text-muted-foreground disabled:border disabled:border-border",
            "px-3",
          )}
          aria-label={actionLabel}
        >
          <Search className="h-4 w-4 shrink-0" />
          {actionLabel}
        </Button>
      </div>
      <p
        role="status"
        className={notice ? "mt-2 text-sm text-muted-foreground" : "sr-only"}
      >
        {notice}
      </p>

      <details className="mt-1 border-t border-border/70 pt-2 text-sm text-muted-foreground">
        <summary className="w-fit cursor-pointer px-1 text-xs font-medium md:px-4">
          {category ? tr("Category · {0}", tr(category === "pickup" ? "Pickup truck" : category === "suv" ? "SUV" : category)) : tr("Filter by category")}
        </summary>
        <div className="mt-3 flex flex-wrap gap-2">
          {CAR_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              onClick={() =>
                useHomeSearch.setState({
                  category: category === c ? undefined : c,
                })
              }
              className="rounded-full border border-border px-3 py-2 text-xs capitalize hover:bg-muted aria-pressed:bg-primary aria-pressed:text-white"
            >
              {tr(c === "pickup" ? "Pickup truck" : c === "suv" ? "SUV" : c)}
            </button>
          ))}
        </div>
      </details>
    </form>
  );
}

/** Day/month display only; URLs and the API retain ISO dates. */
function displayDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}
