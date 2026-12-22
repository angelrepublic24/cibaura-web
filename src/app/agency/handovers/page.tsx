"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { usePermission } from "@/modules/agency/hooks/agency.hook";
import { Today } from "@/modules/agency/components/today";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";

export default function HandoversPage() {
  const tr = useTranslate();
  const { can, isPending, isError, refetch } = usePermission();
  if (isError)
    return (
      <ErrorState title={tr("Could not check your permissions")} onRetry={refetch} />
    );
  if (isPending) return <LoadingState label={tr("Loading your workspace…")} />;
  if (!can("bookings:read") || !can("bookings:handle"))
    return (
      <EmptyState title={tr("You don’t have permission to handle pickups and returns.")} />
    );
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-3xl">{tr("Pickups & returns")}</h1>
      <Today handovers />
    </div>
  );
}
