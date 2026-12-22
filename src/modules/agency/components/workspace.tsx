"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, CarFront, ChevronRight, MapPin } from "lucide-react";
import { useState } from "react";
import {
  useAgencyBranches,
  useAgencySession,
} from "@/modules/agency/hooks/agency.hook";
import {
  assignedBranches,
  roleNames,
} from "@/modules/agency/helpers/workspace";
import { carPhoto } from "@/modules/cars/helpers/cars.helper";
import { isOptimizableImage } from "@/shared/config/media";
import type { Booking } from "@/shared/types/domain";
import { cn } from "@/lib/utils";

export function AgencyIdentity() {
  const tr = useTranslate();
  const { data } = useAgencySession();
  const [failedLogo, setFailedLogo] = useState(false);
  const branches = useAgencyBranches(!!data?.membership);
  if (!data) return null;
  const { agency, membership } = data;
  return (
    <Link
      href="/agency/account"
      className="group flex min-w-0 items-center gap-3 rounded-2xl text-sm"
    >
      <span
        aria-hidden
        className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary text-lg font-extrabold text-white"
      >
        {agency.logoUrl && !failedLogo ? (
          <Image
            src={agency.logoUrl}
            fill
            sizes="44px"
            alt=""
            className="bg-surface object-contain"
            unoptimized
            onError={() => setFailedLogo(true)}
          />
        ) : (
          agency.name.slice(0, 1).toUpperCase()
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 font-bold tracking-tight">
          <span className="truncate">{agency.name}</span>
          {agency.verificationStatus === "verified" && (
            <BadgeCheck
              aria-label={tr("Verified")}
              className="size-4 shrink-0 fill-[#008aff] text-white"
            />
          )}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {tr(agency.kind === "individual" && membership.role === "owner" ? "Private host" : roleNames[membership.role])} ·{" "}
          {assignedBranches(membership.branchScope, branches.data ?? [], tr)}
        </span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground group-hover:text-primary" />
    </Link>
  );
}

export function BookingCover({
  car,
  className,
}: {
  car: Pick<Booking["car"], "primaryPhoto">;
  className?: string;
}) {
  const photo = carPhoto(car);
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-muted text-primary",
        className,
      )}
    >
      {photo && !failed ? (
        <Image
          src={photo}
          fill
          unoptimized={!isOptimizableImage(photo)}
          alt=""
          sizes="(max-width:640px) 112px, 224px"
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <CarFront className="size-7" />
      )}
    </div>
  );
}

export function PickupPlace({ booking }: { booking: Booking }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      <MapPin className="size-3.5 shrink-0" />
      <span className="truncate">
        {booking.pickup.type === "delivery"
          ? "Delivery · " +
            (booking.pickup.deliveryZoneName ?? booking.branch.name)
          : booking.branch.name}
      </span>
    </span>
  );
}
