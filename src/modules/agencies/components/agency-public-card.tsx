import { Localized } from "@/shared/i18n/localized";
import Link from "next/link";
import Image from "next/image";
import { isOptimizableImage } from "@/shared/config/media";
import { ArrowUpRight, Building2, Car as CarIcon, MapPin } from "lucide-react";
import { AgencyCover } from "@/modules/agencies/components/agency-cover";
import type { AgencyPublicProfile } from "@/modules/agencies/types/agencies.types";
import { PrivateHostBadge } from "@/modules/agencies/components/private-host-badge";
import { StarRating } from "@/shared/components/star-rating";
import { FavoriteButton } from "@/shared/components/favorite-button";
import { Card, CardContent } from "@/shared/components/ui/card";

/**
 * Public agency card used by the directory and the favourites page. The heart
 * sits OVER the card (a sibling of the Link, not nested inside the anchor) so it
 * toggles the favourite without navigating.
 */
export function AgencyPublicCard({ agency }: { agency: AgencyPublicProfile }) {
  const { cities, branchCount } = agency;
  const description =
    agency.description?.trim() ||
    (agency.minDriverAge > 0 ? `Minimum driver age is ${agency.minDriverAge}.` : null);

  return (
    <div className="relative min-w-0">
      <Link
        href={`/agencies/${agency.slug}`}
        className="group block h-full rounded-[var(--radius)]"
      >
        <Card className="flex h-full flex-col overflow-hidden rounded-[20px] transition-colors group-hover:border-border-strong">
          <AgencyCover src={agency.bannerUrl} variant="card" />
          <CardContent className="relative flex flex-1 flex-col gap-3 p-5 pt-3">
            <div className="flex min-h-[4.25rem] items-center gap-3">
              <div className="relative -mt-9 size-14 shrink-0 overflow-hidden rounded-2xl border-[3px] border-surface bg-muted shadow-sm">
                {agency.logoUrl ? (
                  <Image
                    src={agency.logoUrl}
                    unoptimized={!isOptimizableImage(agency.logoUrl)}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-contain"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center">
                    <Building2 className="h-5 w-5 text-muted-foreground" />
                  </span>
                )}
              </div>
              <div className="min-w-0">
                {agency.kind === "individual" ? (
                  <PrivateHostBadge kind={agency.kind} className="flex w-fit px-2" />
                ) : (
                  <span className="block text-xs font-medium text-muted-foreground">
                    <Localized text={"Rental agency"} />
                  </span>
                )}
                <h2
                  title={agency.name}
                  className="mt-1 line-clamp-2 text-base font-semibold leading-5 text-foreground group-hover:text-primary [overflow-wrap:anywhere]"
                >
                  {agency.name}
                </h2>
              </div>
            </div>

            <StarRating
              rating={agency.ratingAvg}
              count={agency.reviewCount}
              size={14}
              className="min-h-5"
            />
            {/* Reserve two lines even in a single-column list or a sparse last row. */}
            <div className="min-h-10">
              {description && (
                <p className="line-clamp-2 text-sm leading-5 text-muted-foreground [overflow-wrap:anywhere]">
                  {description}
                </p>
              )}
            </div>

            <div className="mt-auto space-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <CarIcon className="size-3.5" aria-hidden />
                  {agency.carCount}{" "}<Localized text={agency.carCount === 1 ? "car" : "cars"} />
                </span>
                {branchCount > 1 && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="size-3.5" aria-hidden />
                    {branchCount}{" "}<Localized text={agency.kind === "individual" ? "pickup locations" : "branches"} />
                  </span>
                )}
              </div>
              <div className="flex min-h-9 flex-wrap content-start items-center gap-x-3 gap-y-1">
                {cities.slice(0, 2).map((city) => (
                  <span key={city.id} title={city.name} className="inline-flex min-w-0 max-w-full items-center gap-1">
                    <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden />
                    <span className="truncate">{city.name}</span>
                  </span>
                ))}
                {cities.length > 2 && (
                  <span className="text-primary">
                    <span aria-hidden>+{cities.length - 2}</span>
                    <span className="sr-only">
                      {cities.slice(2).map((city) => city.name).join(", ")}
                    </span>
                  </span>
                )}
              </div>
            </div>
            <span className="flex items-center justify-between text-sm font-semibold text-primary">
              <Localized text={"View profile"} />{" "}<ArrowUpRight size={17} />
            </span>
          </CardContent>
        </Card>
      </Link>
      <FavoriteButton agencyId={agency.id} className="absolute right-3 top-3 z-10" />
    </div>
  );
}
