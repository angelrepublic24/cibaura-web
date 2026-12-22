"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";

import { useEffect, useState } from "react";

import { SearchFilters } from "@/shared/components/search-filters";
import { UserCircle } from "lucide-react";
import {
  useAdminUsers,
  useSetUserStatus,
} from "@/modules/admin/hooks/admin.hook";
import type { AdminUser } from "@/modules/admin/types/admin.types";
import { useAuthStore } from "@/shared/auth/store";
import { RoleGuard } from "@/shared/auth/guard";
import { ReasonDialog } from "@/shared/components/reason-dialog";
import { EmptyState, ErrorState } from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { cn } from "@/lib/utils";
/**
 * /admin/users — every account on the platform: search by email/name, filter
 * by role and status, suspend (revokes every session; login answers
 * USER_SUSPENDED) or reactivate. Platform admins and the caller's own account
 * cannot be suspended — the backend answers 400; the row hides the button.
 */

const PAGE_SIZE = 20;

const ROLE_FILTERS = [
  { value: "", label: "All roles" },
  { value: "customer", label: "Customer" },
  { value: "agency_owner", label: "Agency owner" },
  { value: "agency_staff", label: "Agency staff" },
  { value: "platform_admin", label: "Platform admin" },
];

const STATUS_FILTERS = [
  { value: "", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "deleted", label: "Deleted" },
];

const ROLE_LABELS: Record<string, string> = {
  customer: "Customer",
  agency_owner: "Agency owner",
  agency_staff: "Agency staff",
  platform_admin: "Platform admin",
};

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function UserStatusBadge({ status }: { status: string }) {
  const tr = useTranslate();
  if (status === "active") return <Badge variant="success">{tr("Active")}</Badge>;
  if (status === "suspended")
    return <Badge variant="destructive">{tr("Suspended")}</Badge>;
  if (status === "deleted") return <Badge variant="secondary">{tr("Deleted")}</Badge>;
  return <Badge variant="secondary">{status}</Badge>;
}

export default function AdminUsersPage() {
  const tr = useTranslate();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const id = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);
  const query = { q, role, status, page, pageSize: PAGE_SIZE };
  const listQuery = useAdminUsers(query);

  const rows = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const pageCount = total > 0 ? Math.ceil(total / PAGE_SIZE) : 1;

  return (
    <RoleGuard allow={["platform_admin"]}>
      <div>
        <div>
          <h1 className="font-display text-2xl text-foreground">{tr("Users")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr("Every account on the platform. Suspending signs the person out everywhere and blocks new logins until reactivated.")}
          </p>
        </div>

        <div className="mt-6">
          <SearchFilters
            label={tr("Search users")}
            title={tr("User filters")}
            search={search}
            onSearch={setSearch}
            placeholder={tr("Search name or email")}
            filters={{ role, status }}
            fields={[
              { key: "role", label: tr("Role"), options: ROLE_FILTERS.slice(1) },
              {
                key: "status",
                label: tr("Status"),
                options: STATUS_FILTERS.slice(1),
              },
            ]}
            onApply={(values) => {
              setRole(values.role ?? "");
              setStatus(values.status ?? "");
              setPage(1);
            }}
          />
        </div>

        <div className="mt-6">
          {listQuery.isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : listQuery.isError ? (
            <ErrorState
              title={tr("Could not load users")}
              message={listQuery.error.message}
              onRetry={() => listQuery.refetch()}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              title={tr("No users match")}
              description={tr("Try a different search or clear the filters.")}
              className="py-12"
            />
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">
                {total}{" "}{tr("user")}{total === 1 ? "" : "s"}
              </p>
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table
                    className={cn(
                      "w-full min-w-[760px] border-collapse text-sm",
                      listQuery.isFetching && "opacity-60 transition-opacity",
                    )}
                  >
                    <thead>
                      <tr className="border-b border-border text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3 font-medium">{tr("User")}</th>
                        <th className="px-4 py-3 font-medium">Roles</th>
                        <th className="px-4 py-3 font-medium">{tr("Status")}</th>
                        <th className="px-4 py-3 font-medium">{tr("Joined")}</th>
                        <th className="px-4 py-3 font-medium">
                          <span className="sr-only">{tr("Actions")}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((u) => (
                        <UserRow key={u.id} user={u} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {pageCount > 1 ? (
                <div className="mt-6 flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    {tr("Page")}{" "}{page}{" "}{tr("of")}{" "}{pageCount}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || listQuery.isFetching}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      {tr("Previous")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= pageCount || listQuery.isFetching}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {tr("Next")}
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}

function UserRow({ user: u }: { user: AdminUser }) {
  const tr = useTranslate();
  const me = useAuthStore((s) => s.user);
  // The hook refreshes the directory; suspending also revokes every session
  // the user holds, which the server does.
  const setStatus = useSetUserStatus(u.id);
  const [action, setAction] = useState<null | "suspend" | "reactivate">(null);

  const isSelf = me?.id === u.id;
  const isAdmin = u.roles.includes("platform_admin");
  const canSuspend = u.status === "active" && !isSelf && !isAdmin;
  const canReactivate = u.status === "suspended";

  return (
    <tr className="align-middle transition-colors hover:bg-muted/40">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <UserCircle className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {u.name}
              {isSelf ? (
                <span className="ml-1.5 text-xs text-muted-foreground">
                  {tr("(you)")}
                </span>
              ) : null}
              {u.isGuest ? (
                <span className="ml-1.5 text-xs text-muted-foreground">
                  {tr("· guest")}
                </span>
              ) : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {u.email}
              {u.phone ? ` · ${u.phone}` : ""}
            </p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1">
          {u.roles.map((r) => (
            <Badge key={r} variant="secondary">
              {tr(ROLE_LABELS[r] ?? r)}
            </Badge>
          ))}
        </div>
      </td>
      <td className="px-4 py-3">
        <UserStatusBadge status={u.status} />
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
        {fmtDate(u.createdAt)}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right">
        {u.roles.includes("customer") && (
          <Link
            className="mr-3 inline-flex min-h-10 items-center text-sm text-primary underline"
            href={`/admin/verification?customerId=${encodeURIComponent(u.id)}`}
          >
            {tr("Review documents")}
          </Link>
        )}
        {canSuspend ? (
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            onClick={() => setAction("suspend")}
          >
            {tr("Suspend")}
          </Button>
        ) : canReactivate ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setAction("reactivate")}
          >
            {tr("Reactivate")}
          </Button>
        ) : null}

        <ReasonDialog
          open={action === "suspend"}
          onClose={() => setAction(null)}
          title={tr("Suspend {0}?", u.name)}
          description={tr("They are signed out everywhere immediately and cannot sign in again until reactivated. Their bookings are not changed.")}
          field={{
            label: tr("Reason"),
            placeholder: tr("Internal note, e.g. chargeback fraud under review"),
            hint: tr("Kept for the audit trail."),
            minLength: 2,
            maxLength: 300,
            optional: true,
          }}
          confirmLabel={tr("Suspend account")}
          destructive
          onConfirm={async (value) => {
            await setStatus.mutateAsync({ status: "suspended", reason: value });
          }}
        />
        <ReasonDialog
          open={action === "reactivate"}
          onClose={() => setAction(null)}
          title={tr("Reactivate {0}?", u.name)}
          description={tr("They can sign in again right away.")}
          field={{
            label: tr("Note"),
            placeholder: tr("e.g. Dispute resolved"),
            minLength: 2,
            maxLength: 300,
            optional: true,
          }}
          confirmLabel={tr("Reactivate account")}
          onConfirm={async (value) => {
            await setStatus.mutateAsync({ status: "active", reason: value });
          }}
        />
      </td>
    </tr>
  );
}
