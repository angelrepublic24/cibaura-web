"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import Link from "next/link";

import { Building2, ExternalLink } from "lucide-react";
import {
  useAdminAgencies,
  useSetAgencyStatus,
} from "@/modules/admin/hooks/admin.hook";
import type { AdminAgencyRow } from "@/modules/admin/types/admin.types";
import type { AgencyVerificationStatus } from "@/shared/types/domain";
import { RoleGuard } from "@/shared/auth/guard";
import { ReasonDialog } from "@/shared/components/reason-dialog";
import { EmptyState, ErrorState } from "@/shared/components/states";
import { StarRating } from "@/shared/components/star-rating";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";
import { Skeleton } from "@/shared/components/ui/skeleton";
/**
 * /admin/agencies — the platform-wide agencies directory (all statuses).
 *
 * Unlike /admin/agency-applications (the KYC review QUEUE, one status at a
 * time), this is the master list of every agency the platform knows about —
 * verified, pending, rejected or suspended — with their footprint (cities,
 * branches, cars), rating, a jump to their public storefront, and the
 * oversight switch: suspend a verified agency (its dashboard locks and its
 * cars leave search) or reinstate a suspended one. Pending/rejected agencies
 * are decided on the applications queue, not here. The /admin layout already
 * gates platform_admin; we wrap again defensively.
 */

const PAGE_SIZE = 20;

/** The status filter adds an "all" option on top of the persisted statuses. */
type StatusFilter = "all" | AgencyVerificationStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "verified", label: "Verified" },
  { value: "pending", label: "Pending" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
  // Supply that LEFT, not supply that was refused: the owner closed the
  // business when they deleted their account. Filterable because the only way
  // ops learns how much supply has walked is by being able to count it.
  { value: "closed", label: "Closed by owner" },
];

/** ISO datetime (createdAt) → "Aug 1, 2026". */
function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function StatusBadge({ status }: { status: AgencyVerificationStatus }) {
  const tr = useTranslate();
  if (status === "verified") return <Badge variant="success">{tr("Verified")}</Badge>;
  if (status === "rejected")
    return <Badge variant="destructive">{tr("Rejected")}</Badge>;
  if (status === "suspended")
    return <Badge variant="destructive">{tr("Suspended")}</Badge>;
  // Not destructive: nobody did this TO them. Distinct from the two refusals
  // because it is the one status no admin action can undo.
  if (status === "closed") return <Badge variant="secondary">{tr("Closed")}</Badge>;
  return <Badge variant="warning">{tr("Pending")}</Badge>;
}

export default function AdminAgenciesPage() {
  const tr = useTranslate();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const query = useAdminAgencies({
    status: status === "all" ? undefined : status,
    page,
    pageSize: PAGE_SIZE,
  });

  const agencies = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const pageSize = query.data?.pageSize ?? PAGE_SIZE;
  const hasNext = page * pageSize < total;

  function changeStatus(next: StatusFilter) {
    setStatus(next);
    setPage(1); // A new filter yields a new result set — restart at page 1.
  }

  return (
    <RoleGuard allow={["platform_admin"]}>
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl text-foreground">{tr("Agencies")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {tr("Every agency on the platform across all statuses — their footprint, rating, a link to each public storefront, and the suspend switch.")}
            </p>
          </div>
          <div className="w-44 space-y-1.5">
            <Label htmlFor="status-filter" className="text-xs">
              {tr("Status")}
            </Label>
            <Select
              id="status-filter"
              value={status}
              onChange={(e) => changeStatus(e.target.value as StatusFilter)}
            >
              {STATUS_FILTERS.map((s) => (
                <option key={s.value} value={s.value}>
                  {tr(s.label)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-6">
          {query.isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : query.isError ? (
            <ErrorState
              title={tr("Could not load agencies")}
              message={query.error.message}
              onRetry={() => query.refetch()}
            />
          ) : agencies.length === 0 ? (
            <EmptyState
              title={
                status === "all"
                  ? tr("No agencies yet")
                  : tr("No {0} agencies", status)
              }
              description={tr("Nothing to show for this filter.")}
              className="py-12"
            />
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">
                {total}{" "}{tr("agenc")}{total === 1 ? "y" : tr("ies")}
              </p>

              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3 font-medium">{tr("Agency")}</th>
                        <th className="px-4 py-3 font-medium">{tr("Status")}</th>
                        <th className="px-4 py-3 font-medium">{tr("Cities")}</th>
                        <th className="px-4 py-3 text-right font-medium">
                          {tr("Branches")}
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          {tr("Cars")}
                        </th>
                        <th className="px-4 py-3 font-medium">{tr("Rating")}</th>
                        <th className="px-4 py-3 font-medium">{tr("Created")}</th>
                        <th className="px-4 py-3 font-medium">
                          <span className="sr-only">{tr("Actions")}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {agencies.map((a) => (
                        <AgencyRow key={a.id} agency={a} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {(page > 1 || hasNext) && (
                <div className="mt-6 flex items-center justify-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    {tr("Previous")}
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    {tr("Page")}{" "}{page}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!hasNext}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    {tr("Next")}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}

function AgencyRow({ agency }: { agency: AdminAgencyRow }) {
  const tr = useTranslate();
  const [action, setAction] = useState<null | "suspend" | "reactivate">(null);
  // The hook refreshes the directory, the overview counts AND the
  // applications queue — the same agency row appears in all three.
  const setStatus = useSetAgencyStatus(agency.id);

  return (
    <tr className="align-middle transition-colors hover:bg-muted/40">
      {/* Agency identity */}
      <td className="px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Building2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {agency.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              /{agency.slug}
            </p>
          </div>
        </div>
      </td>

      {/* Status */}
      <td className="px-4 py-3">
        <StatusBadge status={agency.verificationStatus} />
      </td>

      {/* Cities */}
      <td className="px-4 py-3 text-muted-foreground">
        {agency.cities.length > 0 ? (
          <span className="line-clamp-2 max-w-[16rem]">
            {agency.cities.join(", ")}
          </span>
        ) : (
          "—"
        )}
      </td>

      {/* Branch count */}
      <td className="px-4 py-3 text-right tabular-nums text-foreground">
        {agency.branchCount}
      </td>

      {/* Car count */}
      <td className="px-4 py-3 text-right tabular-nums text-foreground">
        {agency.carCount}
      </td>

      {/* Rating + reviews ("New" when there are no reviews) */}
      <td className="px-4 py-3">
        <StarRating rating={agency.ratingAvg} count={agency.reviewCount} />
      </td>

      {/* Created */}
      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
        {fmtDate(agency.createdAt)}
      </td>

      {/* Storefront link + oversight actions */}
      <td className="whitespace-nowrap px-4 py-3 text-right">
        <div className="flex items-center justify-end gap-3">
          <Link
            href={`/agencies/${agency.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            {tr("Storefront")}
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          {agency.verificationStatus === "verified" ? (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setAction("suspend")}
            >
              {tr("Suspend")}
            </Button>
          ) : agency.verificationStatus === "suspended" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAction("reactivate")}
            >
              {tr("Reactivate")}
            </Button>
          ) : /*
             * Pending and rejected belong to the applications queue, and a
             * CLOSED agency has no action at all: its owner row is anonymized,
             * so reactivating it would put a storefront and a wallet back on
             * the platform with nobody behind them. The backend 409s both
             * directions (`AgenciesService.assertNotClosed`) — this is just
             * not offering a button that cannot work.
             */
          null}
        </div>

        <ReasonDialog
          open={action === "suspend"}
          onClose={() => setAction(null)}
          title={tr("Suspend {0}?", agency.name)}
          description={tr("Their dashboard locks immediately, their cars leave public search and staff cannot act on bookings. Existing bookings are not cancelled.")}
          field={{
            label: tr("Reason"),
            placeholder: tr("e.g. Repeated no-shows under investigation"),
            hint: tr("Shown to the agency on their locked dashboard."),
            minLength: 2,
            maxLength: 300,
          }}
          confirmLabel={tr("Suspend agency")}
          destructive
          onConfirm={async (value) => {
            await setStatus.mutateAsync({ status: "suspended", reason: value });
          }}
        />
        <ReasonDialog
          open={action === "reactivate"}
          onClose={() => setAction(null)}
          title={tr("Reactivate {0}?", agency.name)}
          description={tr("Restores full dashboard access and puts their cars back in search.")}
          field={{
            label: tr("Note"),
            placeholder: tr("e.g. Issue resolved with the owner"),
            minLength: 2,
            maxLength: 300,
            optional: true,
          }}
          confirmLabel={tr("Reactivate agency")}
          onConfirm={async (value) => {
            await setStatus.mutateAsync({ status: "verified", reason: value });
          }}
        />
      </td>
    </tr>
  );
}
