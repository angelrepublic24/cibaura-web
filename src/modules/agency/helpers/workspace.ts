import type {
  AgencyRequest,
  BranchScope,
  StaffRole,
} from "@/modules/agency/types/agency.types";
import type { Branch, Paginated } from "@/shared/types/domain";

export const roleNames: Record<StaffRole, string> = {
  owner: "Owner",
  manager: "Manager",
  sales: "Sales",
  custom: "Custom access",
};

export function assignedBranches(
  scope: BranchScope,
  branches: readonly Pick<Branch, "id" | "name">[],
  tr: (label: string, ...args: readonly unknown[]) => string,
) {
  if (scope.mode === "all") return tr("All branches");
  if (!scope.branchIds.length) return tr("No assigned branches");
  const names = branches
    .filter((b) => scope.branchIds.includes(b.id))
    .map((b) => b.name);
  if (names.length === scope.branchIds.length) return names.join(" · ");
  const n = scope.branchIds.length;
  return n === 1 ? tr("1 assigned branch") : tr("{0} assigned branches", n);
}

export type WorkingState = "requested" | "accepted" | "active";
export function inWorkspace(
  rows: AgencyRequest[],
  agencyId: string,
  scope: BranchScope,
) {
  return rows.filter(
    (r) =>
      r.agency.id === agencyId &&
      (scope.mode === "all" || scope.branchIds.includes(r.branch.id)),
  );
}

// Each server page is already scoped. Scan every page before counting today's handovers.
export async function loadWorkQueue(
  load: (page: number) => Promise<Paginated<AgencyRequest>>,
  agencyId: string,
  scope: BranchScope,
) {
  const unique = new Map<string, AgencyRequest>();
  for (let page = 1; ; page++) {
    const result = await load(page);
    if (result.page !== page || result.pageSize < 1)
      throw new Error("Unexpected bookings page");
    for (const row of inWorkspace(result.items, agencyId, scope))
      unique.set(row.id, row);
    if (page * result.pageSize >= result.total) break;
  }
  return Array.from(unique.values());
}

export function forDay(
  day: string,
  state: WorkingState,
  rows: AgencyRequest[],
) {
  if (state === "requested")
    return [...rows].sort((a, b) =>
      (a.expiresAt || "z").localeCompare(b.expiresAt || "z"),
    );
  return rows.filter(
    (b) => (state === "accepted" ? b.period.start : b.period.end) === day,
  );
}
