"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { useMe } from "@/modules/auth/hooks/auth.hook";
import { useAuthStore } from "@/shared/auth/store";
import { useAgencySession } from "@/modules/agency/hooks/agency.hook";
import {
  AgencyAccessRevoked,
  isRevokedStatus,
} from "@/modules/agency/components/access-revoked";
import { ApplyForm } from "@/modules/agencies/components/apply-form";
import {
  SignupApplication,
  SignupLanding,
} from "@/modules/agencies/components/signup-page";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { buttonVariants } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { HOST_SIGNUP_PATH } from "@/shared/config/supply";

export default function BecomeAgencyPage() {
  const tr = useTranslate();
  useMe(); // hydrate the session store
  const status = useAuthStore((s) => s.status);
  const hasRole = useAuthStore((s) => s.hasRole);
  const isMember = hasRole("agency_owner", "agency_staff");

  // For an existing member, the verification status decides what they see:
  // verified → dashboard; pending → the upload step; rejected/suspended →
  // the access-revoked state (rejection is terminal — no re-submit).
  const sessionQuery = useAgencySession(status === "authenticated" && isMember);
  const verificationStatus = sessionQuery.data?.agency.verificationStatus;

  if (status !== "authenticated") {
    return <SignupLanding kind="agency" />;
  }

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
      if (isRevokedStatus(verificationStatus)) {
        // Owner rule: a rejected agency lost the platform — the backend 403s
        // document upload/list too, so the old "re-submit" flow is gone.
        return (
          <AgencyAccessRevoked
            status={verificationStatus}
            reason={sessionQuery.data?.agency.verificationReason}
          />
        );
      }
      if (sessionQuery.data.agency.kind === "individual") {
        return (
          <Card>
            <CardContent className="space-y-4 p-6">
              <h1 className="font-display text-xl">
                {tr("You have a private host profile")}
              </h1>
              <Link href={HOST_SIGNUP_PATH} className={buttonVariants()}>
                {tr("Continue as a host")}
              </Link>
            </CardContent>
          </Card>
        );
      }
      if (verificationStatus === "verified") {
        return (
          <Card>
            <CardContent className="flex flex-col items-start gap-4 p-6">
              <span className="inline-flex items-center gap-2 rounded-full bg-success-soft px-3 py-1 text-sm font-medium text-success">
                <BadgeCheck className="h-4 w-4" />{" "}{tr("Verified agency")}
              </span>
              <div>
                <h2 className="font-display text-lg text-foreground">
                  {tr("You're all set")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {tr("Manage your fleet, bookings and documents from the agency dashboard.")}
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
      // Pending owner → let them upload documents.
      return <ApplyForm alreadyApplied status={verificationStatus} />;
    }
    // Plain customer → the full application flow.
    return <ApplyForm />;
  }

  return (
    <SignupApplication kind="agency" isMember={isMember}>
      {application()}
    </SignupApplication>
  );
}
