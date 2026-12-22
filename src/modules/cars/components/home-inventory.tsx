"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { useMemo, useRef } from "react";
import { useCities, useCountries } from "@/modules/catalog/hooks/catalog.hook";
import { useCarListing } from "../hooks/cars.hook";
import { places } from "../helpers/marketplace-destinations";
import { CarCard } from "./car-card";

export function HomeInventory() {
  const tr = useTranslate();
  const cities = useCities();
  const countries = useCountries();
  const catalog = useCarListing("all", {});
  const rail = useRef<HTMLDivElement>(null);
  const cars = catalog.isPlaceholderData ? [] : (catalog.data?.items.slice(0, 3) ?? []);
  const destinations = useMemo(() => {
    const featured = places(cities.data ?? [], countries.data ?? []);
    return featured.sort((a, b) => (a.art ?? "zz").localeCompare(b.art ?? "zz"));
  }, [cities.data, countries.data]);

  return (
    <>
      {destinations.length > 0 && (
        <section aria-label={tr("Explore destinations")} className="mt-10 md:mt-14">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight sm:text-3xl">{tr("Explore destinations")}</h2>
            <div className={destinations.length <= 4 ? "hidden" : "flex shrink-0 gap-1.5"}>
              {[ChevronLeft, ChevronRight].map((Icon, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={i ? tr("Next destinations") : tr("Previous destinations")}
                  onClick={() => {
                    const el = rail.current;
                    if (el)
                      el.scrollBy({
                        left: (i ? 1 : -1) * (el.clientWidth + 16),
                        behavior: "smooth",
                      });
                  }}
                  className="grid size-9 place-items-center rounded-full border border-border bg-white text-primary hover:bg-muted"
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </div>
          <div
            ref={rail}
            className="grid snap-x snap-mandatory auto-cols-[calc(50%_-_0.5rem)] grid-flow-col grid-rows-2 gap-4 overflow-x-auto [scrollbar-width:none] md:auto-cols-[calc(25%_-_0.75rem)] md:grid-rows-1"
          >
            {destinations.map(({ country, city, art }) => (
              <Link
                key={city.id}
                href={
                  "/cars/" +
                  encodeURIComponent(city.slug) +
                  "?country=" +
                  encodeURIComponent(country.code)
                }
                className="group relative isolate flex aspect-[1.2] min-w-0 snap-start items-end justify-between gap-1 overflow-hidden rounded-2xl bg-gradient-to-tr from-navy to-sky-600 p-3 text-white md:aspect-[1.55] lg:p-4"
              >
                {art ? (
                  <Image
                    src={"/marketplace/" + art + ".webp"}
                    fill
                    sizes="(max-width:768px) 46vw,22vw"
                    alt=""
                    className="absolute -z-20 object-cover transition-transform group-hover:scale-105"
                  />
                ) : (
                  <MapPin
                    aria-hidden
                    className="absolute right-3 top-3 -z-20 size-14 text-white/20"
                  />
                )}
                <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                <span className="min-w-0 font-semibold leading-tight tracking-tight [overflow-wrap:anywhere] lg:text-xl">
                  {city.name}
                  <span className="mt-1 block truncate text-xs font-normal text-white/90">
                    {tr(country.name)}
                  </span>
                </span>
                <ArrowUpRight className="hidden size-7 shrink-0 rounded-full border border-white/60 p-1 lg:block" />
              </Link>
            ))}
          </div>
        </section>
      )}
      {cars.length > 0 && (
        <section className="mt-12 md:mt-16">
          <div className="mb-6 flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight sm:text-3xl">{tr("Cars for your trip")}</h2>
            <Link
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
              href="/cars/all"
            >
              {tr("View all")}{" "}<ArrowRight size={16} />
            </Link>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {cars.map((car) => (
              <CarCard
                key={car.id}
                car={car}
                href={`/agencies/${car.agency.slug}/cars/${car.id}`}
                agencyHref={`/agencies/${car.agency.slug}`}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
