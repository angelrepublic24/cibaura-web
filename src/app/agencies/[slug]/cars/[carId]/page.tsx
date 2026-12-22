import { Localized } from "@/shared/i18n/localized";
import { parseCarFilters } from "@/modules/cars/helpers/cars.helper";
import { CarDetail } from "@/modules/cars/components/car-detail";
import { pageMetadata } from "@/shared/seo/metadata";
import {
  carDescription,
  carPath,
  carTitle,
  getPublicAgency,
  getPublicCar,
} from "@/shared/seo/public-api";
import { BreadcrumbJsonLd, VehicleJsonLd } from "@/shared/seo/structured-data";
import { carGallery } from "@/modules/cars/helpers/cars.helper";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { carKeys } from "@/modules/cars/hooks/cars.hook";
import { getAgencyReviews, publicQueryClient } from "@/shared/seo/prefetch";
import { agencyProfileKeys } from "@/modules/agencies/hooks/agencies.hook";
import { AgencyReviews } from "@/modules/agencies/components/agency-profile";
import { StarRating } from "@/shared/components/star-rating";
import Link from "next/link";

/**
 * /agencies/[slug]/cars/[carId] — agency-scoped car detail (Beusun-style
 * store-scoped product URL). The `slug` segment is canonical/cosmetic; the
 * `carId` does the fetching. Trip dates ride in the query string so the
 * SERVER-side quote panel pre-fills them.
 *
 * STATUS CODE: a malformed id, an unpublished draft or a car on a hidden
 * branch must answer a real 404, so there is deliberately NO `loading.tsx`
 * here — a route-level loading file wraps the segment in Suspense and flushes
 * a 200 shell before the page body can call `notFound()`.
 *
 * Unlike the two grid routes, this page gets no in-page skeleton either:
 * `getPublicCar` IS the gate AND the entire above-the-fold content (gallery,
 * title, price, JSON-LD), so there is nothing left to stream behind a
 * fallback. A skeleton here would mean fetching the car twice.
 */
type Props = {
  params: Promise<{ slug: string; carId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props) {
  const car = await getPublicCar((await params).carId);
  return pageMetadata({
    title: `${carTitle(car)} rental in ${car.branch.city.name}`,
    description: carDescription(car),
    path: carPath(car),
    image: carGallery(car)[0],
  });
}

export default async function CarDetailPage({ params, searchParams }: Props) {
  const { carId } = await params;
  const car = await getPublicCar(carId);
  const agency = await getPublicAgency(car.agency.slug);
  const reviews = await getAgencyReviews(agency.slug);
  const filters = parseCarFilters(await searchParams);
  const client = publicQueryClient();
  client.setQueryData(carKeys.detail(carId), car);
  if (reviews)
    client.setQueryData(agencyProfileKeys.reviews(agency.slug, 1), reviews);

  return (
    <div className="marketplace-shell py-8">
      <VehicleJsonLd car={car} agency={agency} reviews={reviews?.items ?? []} />
      <BreadcrumbJsonLd
        items={[
          { name: "Home", path: "/" },
          { name: "Agencies", path: "/agencies" },
          {
            name: car.agency.name,
            path: `/agencies/${encodeURIComponent(car.agency.slug)}`,
          },
          { name: carTitle(car), path: carPath(car) },
        ]}
      />
      <HydrationBoundary state={dehydrate(client)}>
        <CarDetail
          carId={carId}
          initialFrom={filters.from}
          initialTo={filters.to}
        />
        {agency.reviewCount > 0 && (
          <section className="mt-12 border-t border-border pt-8">
            <h2 className="font-display text-2xl">
              <Localized text={"Reviews of"} />{" "}
              <Link
                href={`/agencies/${encodeURIComponent(agency.slug)}`}
                className="text-primary hover:underline"
              >
                {agency.name}
              </Link>
            </h2>
            <p className="my-3 text-sm text-muted-foreground">
              <Localized text={"These reviews describe rentals with this agency, across its fleet."} />
            </p>
            <StarRating rating={agency.ratingAvg} count={agency.reviewCount} />
            <AgencyReviews
              slug={agency.slug}
              reviewCount={agency.reviewCount}
            />
          </section>
        )}
      </HydrationBoundary>
    </div>
  );
}
