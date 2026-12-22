"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMe } from "@/modules/auth/hooks/auth.hook";
import { useAuthStore } from "@/shared/auth/store";
import { getErrorMessage } from "@/shared/api/errors";
import type { Role } from "@/shared/types/domain";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { buttonVariants } from "@/shared/components/ui/button";

/**
 * Simple client-side role guard skeleton wrapped around protected route
 * groups (/account, /agency, /admin) via their layouts.
 *
 * - guest        -> redirect to /auth/login?next=<current path>
 * - wrong role   -> "no access" card (no redirect loop)
 * - hydrating    -> loading block
 * - hydration failed transiently (offline, 5xx) with no user to fall back
 *   on -> error block with retry; a live session is never bounced to login
 *   over a flaky network (only a definitive 401 ends it — see `useMe`)
 *
 * NOTE: this is UX-level gating only. REAL authorization lives in the
 * backend (RBAC on every endpoint); nothing sensitive is trusted to
 * this component.
 */
export function RoleGuard({
  allow,
  children,
}: {
  allow: Role[];
  children: React.ReactNode;
}) {
  const tr = useTranslate();
  const me = useMe(); // hydrate the session store
  const router = useRouter();
  const pathname = usePathname();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);

  const allowed = !!user && allow.some((r) => user.roles.includes(r));

  useEffect(() => {
    if (status === "guest") {
      router.replace(`/auth/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, router, pathname]);

  if (status === "unknown") {
    if (me.isError) {
      return (
        <ErrorState
          title={tr("Could not check your session")}
          message={getErrorMessage(me.error, "Please try again.")}
          onRetry={() => me.refetch()}
        />
      );
    }
    return <LoadingState label={tr("Checking session…")} />;
  }
  if (status === "guest") return <LoadingState label={tr("Redirecting to login…")} />;

  if (!allowed) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <h2 className="text-lg font-semibold">{tr("No access")}</h2>
        <p className="text-sm text-muted-foreground">
          {tr("Your account does not have permission to view this area.")}
        </p>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          {tr("Back to home")}
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
