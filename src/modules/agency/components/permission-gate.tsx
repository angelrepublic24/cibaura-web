"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { usePermission } from "@/modules/agency/hooks/agency.hook";
import { PERMISSION_LABELS } from "@/modules/agency/helpers/agency.helper";
import type { AgencyPermission } from "@/modules/agency/types/agency.types";
import { getErrorMessage } from "@/shared/api/errors";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";

/**
 * Page-level permission gate for agency dashboard screens. Fails CLOSED while
 * the session loads (spinner, never a flash of the "no access" card), shows
 * an error + retry when the session read itself fails (unknown permissions
 * are NOT a denial), and otherwise either renders the page or a calm
 * explanation naming the missing permission. UX only — the backend re-checks
 * every call.
 */
export function PermissionGate({
  permission,
  children,
}: {
  permission: AgencyPermission;
  children: React.ReactNode;
}) {
  const tr = useTranslate();
  const { can, isPending, isError, error, refetch } = usePermission();

  if (isError) {
    return (
      <ErrorState
        title={tr("Could not check your permissions")}
        message={getErrorMessage(error, "Please try again.")}
        onRetry={refetch}
      />
    );
  }
  if (isPending) return <LoadingState label={tr("Checking permissions…")} />;
  if (!can(permission)) {
    return (
      <EmptyState
        title={tr("Not available")}
        description={tr("You need the \"{0}\" permission to open this page. Ask the agency owner to grant it.", tr(PERMISSION_LABELS[permission]))}
      />
    );
  }
  return <>{children}</>;
}
