"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { useMe } from "@/modules/auth/hooks/auth.hook";
import { useAuthStore } from "@/shared/auth/store";
import { useAgencySession } from "@/modules/agency/hooks/agency.hook";
import {
  AgencyAccessRevoked,
  isRevokedStatus,
} from "@/modules/agency/components/access-revoked";
import { HostWizard } from "@/modules/agencies/components/host-wizard";
import {
  SignupApplication,
  SignupLanding,
} from "@/modules/agencies/components/signup-page";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { buttonVariants } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";

export default function BecomeHostPage() {
  const tr = useTranslate();
  useMe(); // hydrate the session store
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const hasRole = useAuthStore((s) => s.hasRole);
  const isMember = hasRole("agency_owner", "agency_staff");

  const sessionQuery = useAgencySession(status === "authenticated" && isMember);
  const agency = sessionQuery.data?.agency;

  if (status !== "authenticated" || !user) {
    return <SignupLanding kind="host" />;
  }

  const userId = user.id;
  function application() {
    if (isMember) {
      if (!sessionQuery.data) {
        return sessionQuery.isError ? (
          <ErrorState
            title={tr("Could not load your profile")}
            onRetry={() => sessionQuery.refetch()}
          />
        ) : (
          <LoadingState label={tr("Loading your profile…")} />
        );
      }
      if (isRevokedStatus(agency?.verificationStatus)) {
        return (
          <AgencyAccessRevoked
            status={agency?.verificationStatus}
            reason={agency?.verificationReason}
          />
        );
      }
      if (agency && agency.kind !== "individual") {
        return (
          <Card>
            <CardContent className="flex flex-col items-start gap-4 p-6">
              <div>
                <h2 className="font-display text-lg text-foreground">
                  {tr("You already manage an agency")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {agency.name}{" "}{tr("is set up as a rent-a-car agency. Add your cars from its dashboard. Each account can manage one rental profile.")}
                </p>
              </div>
              <Link
                href="/agency"
                className={buttonVariants({ variant: "default" })}
              >
                {tr("Go to agency dashboard")}
              </Link>
            </CardContent>
          </Card>
        );
      }
      // Pending or verified individual host → the wizard resumes / confirms.
      return <HostWizard userId={userId} isMember />;
    }

    return <HostWizard userId={userId} isMember={false} />;
  }

  return (
    <SignupApplication kind="host" isMember={isMember}>
      {application()}
    </SignupApplication>
  );
}
