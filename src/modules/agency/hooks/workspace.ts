import { useQuery } from "@tanstack/react-query";
import { useAgencySession } from "@/modules/agency/hooks/agency.hook";
import { agencyService } from "@/modules/agency/services/agency.service";
import { loadWorkQueue } from "@/modules/agency/helpers/workspace";
import type { BookingState } from "@/shared/types/domain";

export function useWorkQueue(state: BookingState, enabled = true) {
  const session = useAgencySession();
  const context = session.isError ? undefined : session.data;
  return useQuery({
    queryKey: [
      "agency",
      "requests",
      { state },
      "workspace",
      context?.agency.id,
      context?.membership.branchScope,
    ],
    enabled:
      enabled && !!context?.membership.permissions.includes("bookings:read"),
    queryFn: ({ signal }) => {
      if (!context) throw new Error("Missing agency session");
      return loadWorkQueue(
        (page) => {
          signal.throwIfAborted();
          return agencyService.requests({ state, page, pageSize: 100 });
        },
        context.agency.id,
        context.membership.branchScope,
      );
    },
    refetchInterval: 60_000,
  });
}
