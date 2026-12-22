"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useCallback, useMemo, useRef, useState } from "react";
import { ChevronDown, Globe, MapPin, Search } from "lucide-react";
import { useCities, useCountries, useRegions } from "@/modules/catalog/hooks/catalog.hook";
import { foldPlace, matchesMarket, places } from "../helpers/marketplace-destinations";
import type { Destination } from "./destination-fields";

type Props = Destination & { onSelect: (place: Destination) => void };

export function HomeDestination({ country, region, city, onSelect }: Props) {
  const tr = useTranslate();
  const countries = useCountries();
  const cities = useCities();
  const regions = useRegions(country, !!country);
  const focusSearch = useCallback((input: HTMLInputElement | null) => {
    input?.focus();
  }, []);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const locations = useMemo(
    () => places(cities.data ?? [], countries.data ?? []),
    [cities.data, countries.data],
  );
  const selected = locations.find((p) => p.country.code === country && p.city.slug === city);
  const market = countries.data?.find((c) => c.code === country);
  const province = regions.data?.find((r) => r.slug === region);
  const search = foldPlace(query);
  const markets = countries.data?.filter((c) => matchesMarket(c, search)) ?? [];
  const districts =
    regions.data?.filter((r) => r.countryId === market?.id && foldPlace(r.name).includes(search)) ??
    [];
  const results = locations.filter(
    (p) =>
      foldPlace(p.city.name).includes(search) ||
      p.airport?.toLowerCase() === search ||
      matchesMarket(p.country, search),
  );
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function choose(code: string, slug = "", area = "") {
    onSelect({ country: code, city: slug, region: area });
    close();
  }
  const item =
    "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-muted focus-visible:bg-muted";
  const loading = countries.isLoading || cities.isLoading || regions.isLoading;

  return (
    <div
      className="relative min-w-0 border-b border-border pb-2 md:border-0 md:pb-0"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="pickup-places"
        className="flex min-h-12 w-full items-center gap-3 rounded-xl px-1 text-left hover:bg-muted md:min-h-16 md:px-4"
        onClick={() => {
          setQuery("");
          setOpen(!open);
        }}
      >
        <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted-foreground">{tr("Pickup location")}</span>
          <span className="block truncate text-sm font-semibold lg:text-base">
            {selected
              ? selected.city.name + ", " + country
              : (province?.name ?? tr(market?.name) ?? tr("Country or city"))}
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
      {open && <div aria-hidden className="fixed inset-0 z-50" onClick={close} />}
      {open && (
        <div
          id="pickup-places"
          className="absolute left-0 top-full z-[60] mt-1 w-full rounded-2xl border border-border bg-surface p-2 shadow-xl md:w-[22rem]"
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              if (search)
                e.currentTarget.querySelector<HTMLButtonElement>("[data-location]")?.click();
            }
          }}
        >
          <label className="flex items-center gap-2 rounded-xl bg-muted px-3 focus-within:ring-2 focus-within:ring-primary">
            <Search className="size-4 shrink-0 text-primary" aria-hidden />
            <input
              type="search"
              ref={focusSearch}
              autoComplete="off"
              placeholder={tr("Country, city or airport code")}
              aria-label={tr("Country, city or airport code")}
              className="h-11 w-full min-w-0 bg-transparent text-base outline-none"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="mt-2 max-h-[min(38dvh,20rem)] overflow-y-auto overscroll-contain">
            {markets.map((c) => (
              <button
                key={c.id}
                data-location
                type="button"
                className={item}
                onClick={() => choose(c.code)}
              >
                <Globe className="size-4 shrink-0 text-primary" />
                {tr(c.name)}
                <span className="ml-auto text-xs text-muted-foreground">{tr("All cities")}</span>
              </button>
            ))}
            {results.map((p) => (
              <button
                key={p.city.id}
                type="button"
                data-location
                className={item}
                onClick={() => choose(p.country.code, p.city.slug)}
              >
                <MapPin className="size-4 shrink-0 text-primary" />
                {p.city.name}, {p.country.code}
                <span className="ml-auto text-xs text-muted-foreground">{p.airport}</span>
              </button>
            ))}
            {districts.map((r) => (
              <button
                type="button"
                key={r.id}
                data-location
                className={item}
                onClick={() => choose(country, "", r.slug)}
              >
                <MapPin className="size-4 shrink-0" />
                {r.name}{" "}
                <span className="ml-auto text-xs capitalize text-muted-foreground">{r.kind}</span>
              </button>
            ))}
            {countries.isError || cities.isError || regions.isError ? (
              <button
                type="button"
                className={item}
                onClick={() => {
                  if (countries.isError) void countries.refetch();
                  if (cities.isError) void cities.refetch();
                  if (regions.isError) void regions.refetch();
                }}
              >
                {tr("Couldn’t load all locations. Try again")}
              </button>
            ) : (
              !markets.length &&
              !results.length &&
              !districts.length && (
                <p role="status" className="p-4 text-sm text-muted-foreground">
                  {loading
                    ? tr("Looking for destinations…")
                    : tr("No matching destinations. Try another city or country.")}
                </p>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
