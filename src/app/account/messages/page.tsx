"use client";
import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import { ChevronRight, MessageCircle, Search } from "lucide-react";
import { ChatPanel } from "@/modules/bookings/components/chat-panel";
import { useMyBookings } from "@/modules/bookings/hooks/bookings.hook";
import { useMenuText } from "@/shared/hooks/menu-preferences";
import { formatIsoDate } from "@/shared/utils/dates";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";

export default function CustomerMessages() {
  const tr = useTranslate();
  const t = useMenuText();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string>();
  const bookings = useMyBookings();
  if (bookings.isLoading) return <LoadingState />;
  if (bookings.isError)
    return (
      <ErrorState
        title={tr("Could not load conversations")}
        onRetry={() => bookings.refetch()}
      />
    );
  const rentals = bookings.data ?? [];
  const needle = search.toLowerCase().trim();
  const shown = rentals.filter((b) =>
    [b.agency.name, b.car.make, b.car.model]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );
  const active = rentals.find((b) => b.id === selected);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">{t("Messages")}</h1>
      {!rentals.length ? (
        <EmptyState
          title={t("No bookings yet")}
          description={t("Messages appear here when you book a car.")}
        />
      ) : (
        <>
          <label className="flex min-h-12 items-center gap-2 rounded-2xl border border-border px-4 text-muted-foreground focus-within:ring-2 focus-within:ring-primary">
            <Search aria-hidden size={20} />
            <input
              type="search"
              className="min-h-11 min-w-0 flex-1 outline-none"
              placeholder={t("Search by car or agency")}
              aria-label={t("Search by car or agency")}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelected(undefined);
              }}
            />
          </label>
          {active ? (
            <>
              <button
                type="button"
                className="flex min-h-11 items-center gap-1 font-bold text-primary"
                onClick={() => setSelected(undefined)}
              >
                <ChevronRight className="rotate-180" size={18} />
                {t("Choose a booking")}
              </button>
              <h2 className="font-semibold">
                {active.agency.name} · {active.car.make} {active.car.model}
              </h2>
              <ChatPanel key={active.id} booking={active} />
            </>
          ) : !shown.length ? (
            <EmptyState title={t("No matches")} />
          ) : (
            <ul className="divide-y divide-border rounded-3xl border border-border bg-surface">
              {shown.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-3 rounded-2xl p-4 text-left hover:bg-muted"
                    onClick={() => setSelected(b.id)}
                  >
                    <MessageCircle
                      aria-hidden
                      className="size-5 shrink-0 text-primary"
                    />
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate">
                        {b.agency.name}
                      </strong>
                      <span className="block truncate text-sm">
                        {b.car.make} {b.car.model}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatIsoDate(b.period.start, tr.language)} –{" "}
                        {formatIsoDate(b.period.end, tr.language)}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
