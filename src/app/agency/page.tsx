"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import {
  CalendarDays,
  CarFront,
  ChevronRight,
  MessagesSquare,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import {
  useAgencySession,
  useAgencyWallet,
  useAllFleet,
  usePermission,
} from "@/modules/agency/hooks/agency.hook";
import { BookingCover } from "@/modules/agency/components/workspace";
import { Today } from "@/modules/agency/components/today";
import { formatMoneyCents } from "@/shared/utils/money";
import { ErrorState, LoadingState } from "@/shared/components/states";

export default function AgencyDashboardPage() {
  const tr = useTranslate();
  const { can, isPending, isError, refetch } = usePermission();
  const { data } = useAgencySession();
  if (isError)
    return (
      <ErrorState title={tr("Could not check your permissions")} onRetry={refetch} />
    );
  if (isPending || !data)
    return <LoadingState label={tr("Loading your workspace…")} />;
  const bookings = can("bookings:read");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{tr("Overview")}</h1>
        {can("calendar:manage") && (
          <Link
            href="/agency/calendar"
            className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-primary hover:border-primary/40"
          >
            <CalendarDays className="size-4" />{" "}{tr("Calendar")}
          </Link>
        )}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {bookings ? (
          <Today />
        ) : can("fleet:read") ? (
          <FleetOverview expanded />
        ) : (
          <section className="agency-blue p-6">
            <h2 className="text-2xl font-semibold">{data.agency.name}</h2>
            <p className="mt-2 text-sm">
              {tr("Your account shows your assigned branches and permissions.")}
            </p>
          </section>
        )}
        <section className="space-y-3">
          <h2 className="text-lg font-bold tracking-tight">{tr("My workspace")}</h2>
          {can("wallet:view") && <EarningsOverview />}
          {bookings && can("fleet:read") && <FleetOverview />}
          {bookings && (
            <Shortcut
              icon={MessagesSquare}
              label={tr("Messages")}
              href="/agency/messages"
              note={
                can("messages:handle")
                  ? tr("Conversations by booking")
                  : tr("Read only")
              }
            />
          )}
          {can("staff:manage") && data.agency.kind !== "individual" && (
            <Shortcut
              icon={Users}
              label={tr("Team permissions")}
              note={tr("Roles and branches")}
              href="/agency/staff"
            />
          )}
          <Shortcut
            icon={ShieldCheck}
            label={tr("My account")}
            note={tr("Access and profile")}
            href="/agency/account"
          />
        </section>
      </div>
    </div>
  );
}

function Shortcut({
  icon: Icon,
  href,
  label,
  note,
}: {
  icon: LucideIcon;
  label: string;
  href: string;
  note: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-sm hover:border-primary/40"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-primary">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {note}
        </span>
      </span>
      <ChevronRight className="size-4 text-primary" />
    </Link>
  );
}

function FleetOverview({ expanded = false }: { expanded?: boolean }) {
  const tr = useTranslate();
  const fleet = useAllFleet();
  const { can } = usePermission();
  const cars = fleet.cars;
  const active = cars.filter((c) => c.status === "active").length;
  const note = fleet.isLoading
    ? tr("Loading fleet…")
    : fleet.isError
      ? tr("Open fleet to retry")
      : tr(cars.length === 1 ? "{0} car" : "{0} cars", cars.length) +
        " · " + (active === 1 ? tr("1 active") : tr("{0} active", active));
  return (
    <div className="space-y-3">
      <Shortcut
        icon={CarFront}
        label={can("fleet:write") ? tr("My fleet") : tr("Fleet · Read only")}
        note={note}
        href="/agency/fleet"
      />
      {expanded &&
        !fleet.isError &&
        cars.slice(0, 5).map((car) => (
          <Link
            key={car.id}
            href={"/agency/fleet/" + car.id}
            className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 hover:border-primary/40"
          >
            <BookingCover car={car} className="h-20 w-24 sm:w-32" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                {car.make?.name} {car.model?.name}
              </p>
              <p className="text-sm capitalize text-muted-foreground">
                {car.year} · {car.status}
              </p>
            </div>
            <ChevronRight className="size-4" />
          </Link>
        ))}
    </div>
  );
}

function EarningsOverview() {
  const tr = useTranslate();
  const wallet = useAgencyWallet();
  return (
    <Link
      href="/agency/wallet"
      className="block rounded-2xl border border-border bg-surface p-5 shadow-sm hover:border-primary/40"
    >
      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-primary">
        <span className="flex items-center gap-2">
          <Wallet className="size-5" />{" "}{tr("Available earnings")}
        </span>
        <ChevronRight className="size-4" />
      </span>
      <span className="mt-3 block text-2xl font-bold tracking-tight">
        {wallet.data && !wallet.isError
          ? formatMoneyCents(
              wallet.data.availableCents,
              wallet.data.account.currency,
            )
          : "—"}
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {wallet.isError ? tr("Open earnings to retry") : tr("Earnings and payouts")}
      </span>
    </Link>
  );
}
