"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useLegalCurrent } from "@/modules/legal/hooks/legal.hook";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * The three tiers of the cancellation policy, rendered from
 * `GET /legal/current`. Shared by the Terms page, the car page and the
 * booking detail so every surface states the SAME figures the backend
 * enforces. Loading shows a skeleton; on error the copy stays honest and
 * points at the booking page (which shows the server's exact quote).
 */
export function CancellationPolicySummary({
  variant = "list",
  className,
}: {
  /** `list` = bullet list (terms page); `inline` = compact paragraph. */
  variant?: "list" | "inline";
  className?: string;
}) {
  const tr = useTranslate();
  const query = useLegalCurrent();

  if (query.isLoading) {
    return (
      <div className={cn("space-y-2", className)} aria-busy="true">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        {tr("The current cancellation figures could not be loaded. Before you cancel, your booking page always shows the exact refund the server will issue.")}{" "}
        <button
          type="button"
          className="text-primary underline underline-offset-2"
          onClick={() => query.refetch()}
        >
          {tr("Try again")}
        </button>
      </p>
    );
  }

  const policy = query.data.cancellationPolicy;

  const hours = (n: number) => tr(n === 1 ? "{0} hour" : "{0} hours", n);
  const days = (n: number) => tr(n === 1 ? "{0} day" : "{0} days", n);
  const points = [
    tr(
      "Free cancellation for up to {0} after the agency accepts. For trips starting soon, the window can end {1} before pickup, but you get at least {2} after acceptance.",
      hours(policy.freeCancellationHours),
      hours(policy.freeCancellationCapHoursBeforePickup),
      hours(policy.freeCancellationMinHours),
    ),
    tr("If you cancel within the free window, the hold is released or the amount already charged is refunded in full."),
    tr("After the free window, the cancellation fee is {0}% of the booking total. The rest is refunded.", policy.lateCancellationRetentionPct),
    policy.earlyReturnPenaltyDays > 0
      ? tr("For early returns recorded by the agency, unused full days are refunded minus a penalty of {0}.", days(policy.earlyReturnPenaltyDays))
      : tr("For early returns recorded by the agency, all unused full days are refunded."),
  ];

  if (variant === "inline") {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        {points.join(" ")}
      </p>
    );
  }

  return (
    <ul className={cn("list-disc space-y-2 pl-5", className)}>
      {points.map((point) => <li key={point}>{point}</li>)}
    </ul>
  );
}
