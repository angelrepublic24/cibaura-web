"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { SearchFilters } from "@/shared/components/search-filters";
import { matchesSearch } from "@/shared/utils/search-filters";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List as ListIcon,
} from "lucide-react";
import {
  useAgencyCalendar,
  useCreateManualBlock,
  useDeleteManualBlock,
  useInvalidateAgencyCalendar,
} from "@/modules/agency/hooks/agency.hook";
import { PermissionGate } from "@/modules/agency/components/permission-gate";
import { useAllFleet } from "@/modules/agency/hooks/agency.hook";
import { useAgencySession } from "@/modules/agency/hooks/agency.hook";
import { occupancyForScope } from "@/modules/agency/helpers/agency.helper";
import { getApiErrorStatus, getErrorMessage } from "@/shared/api/errors";
import type { AgencyCar, OccupancyEntry } from "@/shared/types/domain";
import {
  businessTodayIso,
  isoMonthParts,
  toIsoDate,
  formatIsoDate,
} from "@/shared/utils/dates";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";
import { Textarea } from "@/shared/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * /agency/calendar (`calendar:manage`) — the agency's occupancy (accepted
 * bookings + manual blocks) as a real month-grid calendar with a List
 * fallback. Accepted requests land here automatically: accepting a request
 * inserts a row into CarOccupancy in the same transaction, so
 * `source: "booking"` entries show up the moment they're accepted (the DB
 * exclusion constraint is what actually prevents double-booking — never this
 * screen).
 */
type View = "month" | "list";

// ── month math (plain Date, local) ─────────────────────────────────────────

function shiftMonth(month: string, delta: number): string {
  const { year, month: monthOfYear } = isoMonthParts(month);
  return toIsoDate(new Date(year, monthOfYear - 1 + delta, 1)).slice(0, 7);
}

function monthLabel(month: string, lang: "en" | "es"): string {
  const { year, month: monthOfYear } = isoMonthParts(month);
  return new Date(year, monthOfYear - 1, 1).toLocaleDateString(lang === "es" ? "es" : "en-US", {
    month: "long",
    year: "numeric",
  });
}

/** Six Sun–Sat weeks covering the month grid (Google-Calendar style). */
function monthWeeks(month: string): Date[][] {
  const { year, month: monthOfYear } = isoMonthParts(month);
  const first = new Date(year, monthOfYear - 1, 1);
  const cursor = new Date(first);
  cursor.setDate(first.getDate() - first.getDay()); // rewind to Sunday
  const weeks: Date[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: Date[] = [];
    for (let d = 0; d < 7; d++) {
      week.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** Entries covering a given ISO day — half-open [start, end). */
function entriesForDay(
  entries: OccupancyEntry[],
  isoDay: string,
): OccupancyEntry[] {
  return entries.filter((e) => e.startDate <= isoDay && isoDay < e.endDate);
}

function carLabel(car: AgencyCar | undefined): string {
  if (!car) return "Car";
  const name = `${car.make?.name ?? "Car"} ${car.model?.name ?? ""}`.trim();
  return car.plate ? `${name} · ${car.plate}` : name;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function AgencyCalendarPage() {
  return (
    <PermissionGate permission="calendar:manage">
      <OccupancyCalendar />
    </PermissionGate>
  );
}

function OccupancyCalendar() {
  const tr = useTranslate();
  const [month, setMonth] = useState<string>(businessTodayIso().slice(0, 7));
  const [carId, setCarId] = useState<string>("");
  const [view, setView] = useState<View>("month");
  // BUG-005: buscador del calendario — filtra las entradas visibles por
  // auto (make/model/año/placa) o nota del bloqueo. Declarado aquí (después de
  // view) a propósito: el branch-scope smoke stubea useState por índice.
  const [search, setSearch] = useState<string>("");
  const [source, setSource] = useState("");
  const [showBlockForm, setShowBlockForm] = useState(false);

  // Every car (all pages) — a <select> cannot paginate.
  const fleet = useAllFleet();
  const session = useAgencySession();
  const scope = session.isError
    ? undefined
    : session.data?.membership.branchScope;
  // A selection may become invalid after a reassignment or a shorter API response.
  const selectedCarId = fleet.cars.some((car) => car.id === carId) ? carId : "";

  // Occupancy excludes the end day. A return on the first belongs to the previous month's response.
  const previous = useAgencyCalendar(
    selectedCarId || null,
    shiftMonth(month, -1),
    view === "month" && !fleet.isLoading && !fleet.isError,
  );
  const calendarQuery = useAgencyCalendar(
    selectedCarId || null,
    month,
    !fleet.isLoading && !fleet.isError,
  );

  const deleteBlock = useDeleteManualBlock(
    selectedCarId || null,
    month,
    (blockId) => {
      if (
        !entries.some(
          (entry) => entry.id === blockId && entry.source === "manual_block",
        )
      ) {
        throw new Error(
          tr("This block is no longer available within your access."),
        );
      }
    },
  );

  // carId → label, for booking/block bars under "All cars".
  const carsById = useMemo(() => {
    const map = new Map<string, AgencyCar>();
    for (const c of fleet.cars) map.set(c.id, c);
    return map;
  }, [fleet.cars]);

  const entries =
    fleet.isLoading || fleet.isError
      ? []
      : occupancyForScope(
          [
            ...(calendarQuery.data ?? []),
            ...(view === "month" && !previous.isError
              ? (previous.data ?? []).filter(
                  (e) => e.source === "booking" && e.endDate === month + "-01",
                )
              : []),
          ],
          fleet.cars,
          scope,
        )
          .filter((entry) => !selectedCarId || entry.carId === selectedCarId)
          .filter((entry) => {
            const car = carsById.get(entry.carId);
            return (
              (!source || entry.source === source) &&
              matchesSearch(search, [
                carLabel(car),
                car?.plate,
                car?.plate?.replace(/[^a-zA-Z0-9]/g, ""),
                car?.year,
                entry.note,
              ])
            );
          });
  const isCurrentMonth = month === businessTodayIso().slice(0, 7);

  const invalidate = useInvalidateAgencyCalendar(selectedCarId || null, month);

  return (
    <div>
      {/* Header: title + view toggle + Add block. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{tr("Calendar")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-md border border-border">
            <button
              type="button"
              onClick={() => setView("month")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm transition-colors",
                view === "month"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <CalendarDays className="h-4 w-4" />{" "}{tr("Month")}
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              className={cn(
                "inline-flex items-center gap-1.5 border-l border-border px-3 py-1.5 text-sm transition-colors",
                view === "list"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <ListIcon className="h-4 w-4" />{" "}{tr("List")}
            </button>
          </div>
          <Button variant="outline" onClick={() => setShowBlockForm((v) => !v)}>
            {showBlockForm ? tr("Close") : tr("Add manual block")}
          </Button>
        </div>
      </div>

      {/* Toolbar: month nav + car filter + legend. */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label={tr("Previous month")}
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-32 text-center text-base font-semibold text-foreground">
            {monthLabel(month, tr.language)}
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label={tr("Next month")}
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {!isCurrentMonth ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMonth(businessTodayIso().slice(0, 7))}
            >
              {tr("Today")}
            </Button>
          ) : null}
        </div>

        <Legend />
      </div>
      <div className="mt-4">
        <SearchFilters
          title={tr("Calendar filters")}
          label={tr("Search calendar")}
          placeholder={tr("Car, plate or note")}
          search={search}
          onSearch={setSearch}
          filters={{ car: selectedCarId, source }}
          onApply={(values) => {
            setCarId(values.car ?? "");
            setSource(values.source ?? "");
          }}
          fields={[
            {
              key: "source",
              label: tr("Type"),
              options: [
                { value: "booking", label: tr("Bookings") },
                { value: "manual_block", label: tr("Manual blocks") },
              ],
            },
            {
              key: "car",
              label: tr("Car"),
              preserveOptionLabels: true,
              options: fleet.cars.map((c) => ({
                value: c.id,
                label: carLabel(c) + " · " + c.year,
              })),
            },
          ]}
        />
      </div>

      {showBlockForm ? (
        <ManualBlockForm
          cars={fleet.cars}
          carsLoading={fleet.isLoading || fleet.isError}
          onDone={() => {
            setShowBlockForm(false);
            invalidate();
          }}
        />
      ) : null}

      <div className="mt-6">
        {fleet.isError ? (
          <ErrorState
            title={tr("Could not load accessible cars")}
            onRetry={() => fleet.refetch()}
          />
        ) : fleet.isLoading || calendarQuery.isLoading ? (
          <LoadingState label={tr("Loading occupancy…")} />
        ) : calendarQuery.isError ? (
          <ErrorState
            title={tr("Could not load the calendar")}
            message={calendarQuery.error.message}
            onRetry={() => calendarQuery.refetch()}
          />
        ) : view === "month" ? (
          <MonthGrid
            key={month}
            mayRead={
              !!session.data?.membership.permissions?.includes("bookings:read")
            }
            previousUnavailable={previous.isError || previous.isLoading}
            month={month}
            entries={entries}
            carsById={carsById}
            singleCar={!!selectedCarId}
          />
        ) : entries.length === 0 ? (
          <EmptyState
            title={tr("Nothing on the calendar this month")}
            description={tr("Accepted bookings and manual blocks will show up here.")}
          />
        ) : (
          <OccupancyList
            entries={entries}
            carsById={carsById}
            singleCar={!!selectedCarId}
            onRemove={(id) => deleteBlock.mutate(id)}
            removing={deleteBlock.isPending}
            removeError={deleteBlock.isError ? deleteBlock.error : undefined}
          />
        )}
      </div>

      <p className="mt-6 text-xs text-muted-foreground">
        {tr("Accepted requests appear here automatically. Conflicts are always enforced by the database, never by this screen.")}
      </p>
    </div>
  );
}

// ── legend ──────────────────────────────────────────────────────────────────

function Legend() {
  const tr = useTranslate();
  return (
    <div className="flex w-full flex-wrap items-center gap-3 pb-2 text-xs text-muted-foreground lg:w-auto">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-primary" />{" "}{tr("Booking")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />{" "}{tr("Manual block")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-emerald-600" />
        {tr("Return")}
      </span>
    </div>
  );
}

// ── month grid ───────────────────────────────────────────────────────────────

function MonthGrid({
  mayRead,
  previousUnavailable,
  month,
  entries,
  carsById,
  singleCar,
}: {
  month: string;
  mayRead: boolean;
  previousUnavailable: boolean;
  entries: OccupancyEntry[];
  carsById: Map<string, AgencyCar>;
  singleCar: boolean;
}) {
  const tr = useTranslate();
  const weeks = useMemo(() => monthWeeks(month), [month]);
  const monthIndex = Number(month.split("-")[1]) - 1;
  const today = businessTodayIso();
  const [day, setDay] = useState(
    today.startsWith(month) ? today : month + "-01",
  );
  const agenda = entries.filter(
    (e) =>
      e.startDate <= day &&
      (e.endDate > day || (e.source === "booking" && e.endDate === day)),
  );

  return (
    <>
      <div className="overflow-hidden rounded-[var(--radius)] border border-border bg-surface shadow-sm">
        {/* Weekday header */}
        <div className="grid grid-cols-7 border-b border-border bg-muted/40">
          {WEEKDAYS.map((d) => (
            <div
              key={tr(d)}
              className="px-2 py-2 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground"
            >
              {d}
            </div>
          ))}
        </div>

        {/* Weeks */}
        <div className="grid grid-cols-7">
          {weeks.flat().map((date, i) => {
            const iso = toIsoDate(date);
            const inMonth = date.getMonth() === monthIndex;
            const isToday = iso === today;
            const dayEntries = inMonth ? entriesForDay(entries, iso) : [];
            const returns =
              inMonth &&
              entries.some((e) => e.source === "booking" && e.endDate === iso);
            const shown = dayEntries.slice(0, 3);
            const extra = dayEntries.length - shown.length;
            return (
              <div
                key={iso}
                className={cn(
                  "relative min-w-0 min-h-16 border-b border-r border-border p-1 md:min-h-24 md:p-1.5",
                  iso === day && "bg-accent-soft",
                  i % 7 === 6 && "border-r-0",
                  !inMonth && "bg-muted/30 text-muted-foreground",
                )}
              >
                {inMonth && (
                  <button
                    type="button"
                    aria-label={tr("Schedule for {0}", formatIsoDate(iso, tr.language))}
                    aria-pressed={day === iso}
                    onClick={() => setDay(iso)}
                    className="absolute inset-0 z-10 cursor-pointer rounded-lg hover:ring-1 hover:ring-inset hover:ring-primary/40 focus-visible:outline-offset-[-3px]"
                  />
                )}
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      returns && "bg-emerald-600",
                    )}
                  />
                  <span
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs",
                      isToday
                        ? "bg-primary font-semibold text-primary-foreground"
                        : inMonth
                          ? "text-foreground"
                          : "text-muted-foreground",
                    )}
                  >
                    {date.getDate()}
                  </span>
                </div>
                <div className="mt-0.5 hidden space-y-1 md:block">
                  {shown.map((e) => (
                    <DayBar
                      key={e.id}
                      entry={e}
                      label={
                        singleCar
                          ? (e.note ??
                            (e.source === "booking" ? tr("Booked") : tr("Blocked")))
                          : carLabel(carsById.get(e.carId))
                      }
                    />
                  ))}
                  {extra > 0 ? (
                    <div className="px-1 text-[11px] text-muted-foreground">
                      +{extra}{" "}{tr("more")}
                    </div>
                  ) : null}
                </div>
                {dayEntries.length > 0 && (
                  <span
                    className={cn(
                      "mx-auto block size-1.5 rounded-full md:hidden",
                      dayEntries.some((e) => e.source === "booking")
                        ? "bg-primary"
                        : "bg-amber-500",
                    )}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
      <section className="mt-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="font-bold">{formatIsoDate(day, tr.language)}</h2>
        {previousUnavailable && day === month + "-01" && (
          <p className="text-sm text-muted-foreground">
            {tr("Returns from last month are unavailable.")}
          </p>
        )}
        {!agenda.length && (
          <p className="mt-2 text-sm text-muted-foreground">
            {tr("No entries for this day.")}
          </p>
        )}
        <ul className="divide-y divide-border">
          {agenda.map((entry) => {
            const isReturn = entry.endDate === day;
            const label =
              entry.source === "manual_block"
                ? tr("Blocked")
                : isReturn
                  ? tr("Return")
                  : entry.startDate === day
                    ? tr("Pickup")
                    : tr("On the road");
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-3 py-3 text-sm"
              >
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold",
                    isReturn
                      ? "bg-success-soft text-success"
                      : "bg-muted text-primary",
                  )}
                >
                  {label}
                </span>
                <span>{carLabel(carsById.get(entry.carId))}</span>
                {mayRead && entry.bookingId && (
                  <Link
                    className="ml-auto font-semibold text-primary hover:underline"
                    href={"/agency/requests/" + entry.bookingId}
                  >
                    {tr("View booking →")}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function DayBar({ entry, label }: { entry: OccupancyEntry; label: string }) {
  const booking = entry.source === "booking";
  return (
    <div
      title={`${entry.startDate} → ${entry.endDate}${entry.note ? ` · ${entry.note}` : ""}`}
      className={cn(
        "truncate rounded px-1.5 py-0.5 text-[11px] leading-tight",
        booking
          ? "bg-primary/12 text-primary"
          : "bg-amber-500/15 text-amber-700",
      )}
    >
      {label}
    </div>
  );
}

// ── list view (kept from the original placeholder) ──────────────────────────

function OccupancyList({
  entries,
  carsById,
  singleCar,
  onRemove,
  removing,
  removeError,
}: {
  entries: OccupancyEntry[];
  carsById: Map<string, AgencyCar>;
  singleCar: boolean;
  onRemove: (id: string) => void;
  removing: boolean;
  removeError: unknown;
}) {
  const tr = useTranslate();
  return (
    <div className="space-y-2">
      {removeError ? (
        <p className="text-sm text-red-600">
          {/* Mirrors the ManualBlockForm error line: a real 409 means the
              occupancy changed under us; anything else (the client-side access
              guard throw, a network/5xx failure) falls back to its message. */}
          {getApiErrorStatus(removeError) === 409
            ? tr("This block was just changed elsewhere. Refresh the calendar and try again.")
            : getErrorMessage(
                removeError,
                "Could not remove this block. Try again.",
              )}
        </p>
      ) : null}
      {entries.map((o) => (
        <div
          key={o.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"
        >
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={o.source === "booking" ? "success" : "warning"}>
              {o.source === "booking" ? tr("Booking") : tr("Manual block")}
            </Badge>
            {!singleCar ? (
              <span className="font-medium text-foreground">
                {carLabel(carsById.get(o.carId))}
              </span>
            ) : null}
            <span>
              {o.startDate} → {o.endDate}
            </span>
            {o.note ? (
              <span className="text-muted-foreground">{o.note}</span>
            ) : null}
          </div>
          {o.source === "manual_block" ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={removing}
              onClick={() => onRemove(o.id)}
            >
              {tr("Remove")}
            </Button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

// ── manual block form (unchanged behaviour) ─────────────────────────────────

function ManualBlockForm({
  cars,
  carsLoading,
  onDone,
}: {
  cars: AgencyCar[];
  carsLoading: boolean;
  onDone: () => void;
}) {
  const tr = useTranslate();
  const [blockCarId, setBlockCarId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");

  // The parent owns the refresh (`onDone`), because it is the one that knows
  // which month and car the calendar is showing.
  const create = useCreateManualBlock((input) => {
    if (carsLoading || !cars.some((car) => car.id === input.carId)) {
      throw new Error(tr("Select an available car within your access."));
    }
  });
  const mutation = {
    isPending: create.isPending,
    isError: create.isError,
    error: create.error,
    mutate: () =>
      create.mutate(
        { carId: blockCarId, from, to, note: note || undefined },
        { onSuccess: onDone },
      ),
  };

  const selectedCarId = cars.some((car) => car.id === blockCarId)
    ? blockCarId
    : "";
  const ready =
    !carsLoading &&
    !!selectedCarId &&
    !!from &&
    !!to &&
    from >= businessTodayIso() &&
    to > from;

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-base">{tr("New manual block")}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-3 text-sm text-muted-foreground">
          {tr("Rented the car by phone or WhatsApp? Block the dates here so the app can never double-book it.")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="mb-car">{tr("Car")}</Label>
            <Select
              id="mb-car"
              value={selectedCarId}
              disabled={carsLoading}
              onChange={(e) => setBlockCarId(e.target.value)}
            >
              <option value="">
                {carsLoading ? tr("Loading cars…") : tr("Select a car")}
              </option>
              {cars.map((c) => (
                <option key={c.id} value={c.id}>
                  {carLabel(c)} · {c.year}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mb-from">{tr("From")}</Label>
            <Input
              id="mb-from"
              type="date"
              min={businessTodayIso()}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mb-to">{tr("To (exclusive)")}</Label>
            <Input
              id="mb-to"
              type="date"
              min={from || businessTodayIso()}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="mb-note">{tr("Note (optional)")}</Label>
            <Textarea
              id="mb-note"
              placeholder={tr("e.g. WhatsApp rental — Juan P.")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        {mutation.isError ? (
          <p className="mt-3 text-sm text-red-600">
            {/* La pista de solape SOLO en un 409 real del servidor. Antes se
                concatenaba a CUALQUIER error, así que un fallo de red
                ("Network Error") se leía como "las fechas se solapan", lo que
                hacía creer que la validación era global en vez de por auto
                (BUG-003). */}
            {getApiErrorStatus(mutation.error) === 409
              ? tr("Those dates overlap an existing booking or block for this car. Pick a free range.")
              : getErrorMessage(mutation.error, "Could not save. Try again.")}
          </p>
        ) : null}

        <Button
          className="mt-4"
          disabled={!ready || mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? tr("Blocking…") : tr("Block dates")}
        </Button>
      </CardContent>
    </Card>
  );
}
