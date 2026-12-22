"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { SearchFilters } from "@/shared/components/search-filters";
import {
  choices,
  matchesSearch,
  type FilterValues,
} from "@/shared/utils/search-filters";
import { useState } from "react";
import {
  useAgencyBranches,
  useAgencySession,
  useAgencyStaff,
  usePermission,
  useRemoveStaff,
} from "@/modules/agency/hooks/agency.hook";
import { assignedBranches } from "@/modules/agency/helpers/workspace";
import {
  BUNDLE_LABELS,
  PERMISSION_LABELS,
} from "@/modules/agency/helpers/agency.helper";
import type { StaffMember } from "@/modules/agency/types/agency.types";
import { StaffForm } from "@/modules/agency/components/staff-form";
import { getErrorMessage } from "@/shared/api/errors";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { Skeleton } from "@/shared/components/ui/skeleton";

/** Human label for a member's branch scope. */

/**
 * /agency/staff — invite teammates and control what each can do (RBAC).
 * Gated on `staff:manage`: the nav already hides the link, but direct
 * navigation must not render the UI either — the guard below enforces that.
 * The server re-checks every mutation regardless.
 */
export default function AgencyStaffPage() {
  const tr = useTranslate();
  const session = useAgencySession();
  const {
    can,
    isPending: permPending,
    isError: permError,
    error: permErrorValue,
    refetch: refetchPermissions,
  } = usePermission();

  // A failed session read means permissions are UNKNOWN — never "no access".
  if (permError) {
    return (
      <ErrorState
        title={tr("Could not check your permissions")}
        message={getErrorMessage(permErrorValue, "Please try again.")}
        onRetry={refetchPermissions}
      />
    );
  }

  if (permPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (session.data?.agency.kind === "individual")
    return (
      <EmptyState
        title={tr("Individual host account")}
        description={tr("Team members are available to business agencies.")}
      />
    );
  if (!can("staff:manage")) {
    return (
      <EmptyState
        title={tr("No access")}
        description={tr("You don't have permission to manage staff. Ask an owner or a manager with staff access.")}
      />
    );
  }

  return <StaffManager />;
}

function StaffManager() {
  const tr = useTranslate();
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const query = useAgencyStaff();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<FilterValues>({});
  const members = (query.data ?? []).filter(
    (m) =>
      matchesSearch(search, [m.name, m.email]) &&
      (!filters.status ||
        (m.isActive ? "active" : "inactive") === filters.status) &&
      (!filters.role || m.role === filters.role),
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{tr("Team permissions")}</h1>
        <Button
          onClick={() => {
            setEditingId(null);
            setShowCreate((v) => !v);
          }}
        >
          {showCreate ? tr("Close") : tr("Add staff member")}
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {tr("Invite teammates and choose exactly what each of them can do.")}
      </p>

      {!showCreate && !editingId && !!query.data?.length && (
        <div className="mt-5">
          <SearchFilters
            label={tr("Search team")}
            title={tr("Team filters")}
            placeholder={tr("Name or email")}
            search={search}
            onSearch={setSearch}
            filters={filters}
            onApply={setFilters}
            fields={[
              {
                key: "role",
                label: tr("Role"),
                options: choices(["manager", "sales", "custom"]),
              },
              {
                key: "status",
                label: tr("Status"),
                options: choices(["active", "inactive"]),
              },
            ]}
          />
        </div>
      )}
      {showCreate ? (
        <div className="mt-6">
          <StaffForm mode="create" onDone={() => setShowCreate(false)} />
        </div>
      ) : null}

      <div className="mt-6">
        {query.isLoading ? (
          <LoadingState label={tr("Loading staff…")} />
        ) : query.isError ? (
          <ErrorState
            title={tr("Could not load staff")}
            message={query.error.message}
            onRetry={() => query.refetch()}
          />
        ) : !!query.data?.length && !members.length ? (
          <EmptyState
            title={tr("No matching team members")}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setFilters({});
                }}
              >
                {tr("Clear search and filters")}
              </Button>
            }
          />
        ) : (query.data?.length ?? 0) === 0 ? (
          <EmptyState
            title={tr("No staff yet")}
            description={tr("Add your first teammate to share the workload — you control what they can see and do.")}
            action={
              <Button onClick={() => setShowCreate(true)}>
                {tr("Add staff member")}
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {members.map((member) =>
              editingId === member.id ? (
                <StaffForm
                  key={member.id}
                  mode="edit"
                  member={member}
                  onDone={() => setEditingId(null)}
                />
              ) : (
                <StaffRow
                  key={member.id}
                  member={member}
                  onEdit={() => {
                    setShowCreate(false);
                    setEditingId(member.id);
                  }}
                />
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function StaffRow({
  member,
  onEdit,
}: {
  member: StaffMember;
  onEdit: () => void;
}) {
  const tr = useTranslate();
  const [confirming, setConfirming] = useState(false);

  // The hook refreshes the roster; closing the confirmation is ours.
  const remove = useRemoveStaff(member.id);
  const branches = useAgencyBranches();

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{member.name}</p>
            <Badge variant="accent">{tr(BUNDLE_LABELS[member.role])}</Badge>
            <Badge variant={member.isActive ? "success" : "secondary"}>
              {member.isActive ? tr("Active") : tr("Inactive")}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {member.email} ·{" "}
            {assignedBranches(member.branchScope, branches.data ?? [], tr)}
          </p>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-semibold text-primary">
              {tr("Permissions (")}{member.permissions.length})
            </summary>
            <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
              {member.permissions.map((p) => (
                <li key={p} className="rounded-lg bg-muted px-3 py-2">
                  {tr(PERMISSION_LABELS[p])}
                </li>
              ))}
            </ul>
          </details>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {confirming ? (
            <>
              <span className="text-sm text-muted-foreground">
                {tr("Deactivate")}{" "}{member.name}?
              </span>
              <Button
                variant="destructive"
                size="sm"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(undefined, {
                    onSuccess: () => setConfirming(false),
                  })
                }
              >
                {remove.isPending ? tr("Deactivating…") : tr("Confirm")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={remove.isPending}
                onClick={() => setConfirming(false)}
              >
                {tr("Cancel")}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={onEdit}>
                {tr("Edit")}
              </Button>
              {member.isActive ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirming(true)}
                >
                  {tr("Deactivate")}
                </Button>
              ) : null}
            </>
          )}
        </div>

        {remove.isError ? (
          <p className="w-full text-sm text-red-600">{remove.error.message}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
