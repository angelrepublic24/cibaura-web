"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  authKeys,
  useExportMyData,
  useMe,
  useUpdateMe,
} from "@/modules/auth/hooks/auth.hook";
import { DeleteAccountCard } from "@/modules/auth/components/delete-account-card";
import { useMyBookings } from "@/modules/bookings/hooks/bookings.hook";
import { BlockedSubjectsPanel } from "@/modules/moderation/components/blocked-subjects-panel";
import { useHasModerationRole } from "@/modules/moderation/hooks/use-moderation-gate.hook";
import { useAuthStore } from "@/shared/auth/store";
import { getErrorMessage } from "@/shared/api/errors";
import { Button } from "@/shared/components/ui/button";
import { ErrorState, LoadingState } from "@/shared/components/states";
import type { User } from "@/shared/types/domain";
import { SettingsPageTitle } from "./settings-section";

function MarketingPreference({ user }: { user: User }) {
  const tr = useTranslate();
  const [draft, setDraft] = useState<boolean | null>(null);
  const optIn = draft ?? user.marketingOptIn === true;
  const mutation = useUpdateMe();
  const qc = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);
  return (
    <section className="settings-surface">
      <div className="settings-surface-head">
        <h3>{tr("Communication preferences")}</h3>
        <p>{tr("Choose optional updates. Important account notices stay enabled.")}</p>
      </div>
      <div className="settings-surface-body">
        <div className="settings-reference-row">
          <div>
            <h4>{tr("Rental & security updates")}</h4>
            <p>
              {tr("Reservation changes, verification requests and important account notices.")}
            </p>
          </div>
          <span className="text-xs text-muted-foreground">{tr("Essential")}</span>
        </div>
        <div className="settings-reference-row">
          <div>
            <h4>{tr("Offers & news")}</h4>
            <p>{tr("Optional marketing updates from Cibaura.")}</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={optIn}
              onChange={(event) => setDraft(event.target.checked)}
              disabled={mutation.isPending}
            />
            {tr("Receive offers and news")}
          </label>
        </div>
        {mutation.isError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {getErrorMessage(mutation.error, "Could not save your preference.")}
          </p>
        )}
        {mutation.isSuccess && optIn === user.marketingOptIn && (
          <p role="status" className="mt-3 text-sm text-success">
            {tr("Preference saved.")}
          </p>
        )}
      </div>
      <div className="settings-action-bar">
        <p>{tr("You can change this preference at any time.")}</p>
        <Button
          type="button"
          disabled={mutation.isPending || optIn === user.marketingOptIn}
          onClick={() =>
            mutation.mutate(
              { marketingOptIn: optIn },
              {
                onSuccess: (updated) => {
                  setDraft(null);
                  setUser(updated);
                  qc.setQueryData(authKeys.me(), updated);
                },
              },
            )
          }
        >
          {mutation.isPending ? tr("Saving…") : tr("Save preference")}
        </Button>
      </div>
    </section>
  );
}

function DataDownload() {
  const tr = useTranslate();
  const exportData = useExportMyData();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return (
    <div className="settings-reference-row">
      <div>
        <h4>{tr("Get a copy of your data")}</h4>
        <p>
          {tr("Download your profile, verification and file metadata, own rental/payment history, saved-card display details, reviews, sent messages, favorites, blocks, reports and notifications.")}
        </p>
        <p>
          {tr("File contents, private links, secrets, gateway references and other people's identity details are excluded.")}
        </p>
        {exportData.isError && (
          <p role="alert" className="text-destructive">
            {getErrorMessage(
              exportData.error,
              "Could not download your data. Please try again.",
            )}
          </p>
        )}
        {url && (
          <a
            className="mt-2 inline-block text-primary underline"
            href={url}
            download="cibaura-my-data.json"
          >
            {tr("Download ready — save JSON file")}
          </a>
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={exportData.isPending}
        onClick={() =>
          exportData.mutate(undefined, {
            onSuccess: (blob) => {
              const next = URL.createObjectURL(blob);
              setUrl(next);
              const link = document.createElement("a");
              link.href = next;
              link.download = "cibaura-my-data.json";
              document.body.append(link);
              link.click();
              link.remove();
            },
          })
        }
      >
        {exportData.isPending ? tr("Downloading…") : tr("Download my data")}
      </Button>
    </div>
  );
}

function ClosureReview() {
  const tr = useTranslate();
  const bookings = useMyBookings();
  if (bookings.isError)
    return (
      <ErrorState
        title={tr("Could not review open rentals")}
        message={getErrorMessage(bookings.error, "Please try again.")}
        onRetry={() => bookings.refetch()}
      />
    );
  if (!bookings.data) return <LoadingState label={tr("Checking your rentals…")} />;
  const active = bookings.data.filter((booking) =>
    ["requested", "accepted", "active"].includes(booking.state),
  );
  return (
    <div className="mt-5 space-y-4 border-t border-border pt-5">
      <h4 className="font-medium">{tr("Before you continue")}</h4>
      <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
        <li>
          {tr("Accounts with requested, accepted or active rentals cannot be deleted.")}
        </li>
        <li>{tr("Download any information you want to keep.")}</li>
        <li>
          {tr("Your profile is anonymized, saved cards and identity documents are deleted, and sessions are revoked. Booking/payment records remain for the legal retention period.")}
        </li>
        <li>
          {tr("Agency owners may also have business obligations checked when confirming deletion.")}
        </li>
      </ul>
      <p className="text-sm">
        {tr("Closing your account does not cancel an active rental.")}
      </p>
      {active.length > 0 ? (
        <div className="rounded-lg border border-border p-4">
          <p className="font-medium">
            {tr("You have")}{" "}{active.length}{" "}{tr("open rental")}{active.length === 1 ? "" : "s"}
            .
          </p>
          <ul className="mt-3 space-y-2">
            {active.map((booking) => (
              <li key={booking.id}>
                <Link
                  className="text-sm text-primary underline"
                  href={`/account/bookings/${booking.id}`}
                >
                  {booking.car.make} {booking.car.model} · {booking.state}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            {tr("Finish or cancel these rentals before closing your account.")}
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {tr("No requested, accepted or active rentals were found. The server checks your eligibility again when you confirm.")}
          </p>
          <DeleteAccountCard className="w-full max-w-none" />
        </>
      )}
    </div>
  );
}

export function PrivacyPanel({
  initialClosure = false,
  initialBlocks = false,
}: {
  initialClosure?: boolean;
  initialBlocks?: boolean;
}) {
  const tr = useTranslate();
  const profile = useMe();
  const canHaveBlocks = useHasModerationRole();
  const [showBlocks, setShowBlocks] = useState(initialBlocks);
  const [showClosure, setShowClosure] = useState(initialClosure);
  if (profile.isError)
    return (
      <ErrorState
        title={tr("Could not load privacy settings")}
        message={getErrorMessage(profile.error, "Please try again.")}
        onRetry={() => profile.refetch()}
      />
    );
  if (!profile.data) return <LoadingState label={tr("Loading privacy settings…")} />;
  return (
    <div>
      <SettingsPageTitle
        title={tr("Privacy & account")}
        description={tr("Your preferences, information and account controls.")}
      />
      <MarketingPreference key={profile.data.id} user={profile.data} />
      <section className="settings-surface">
        <div className="settings-surface-head">
          <h3>{tr("Your information")}</h3>
          <p>{tr("See how your information is used and download your own data.")}</p>
        </div>
        <div className="settings-surface-body">
          <DataDownload />
          <details className="py-4">
            <summary className="cursor-pointer text-sm font-medium">
              {tr("Data use & privacy")}
            </summary>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="font-medium">{tr("Profile & contact")}</dt>
                <dd className="text-muted-foreground">
                  {tr("Account access, rental agreements and booking communication.")}
                </dd>
              </div>
              <div>
                <dt className="font-medium">{tr("Identity documents")}</dt>
                <dd className="text-muted-foreground">
                  {tr("Private review by authorized reviewers. Additional requests include their own reason and status.")}
                </dd>
              </div>
              <div>
                <dt className="font-medium">{tr("Payments")}</dt>
                <dd className="text-muted-foreground">
                  {tr("Saved-card references and transaction history. Card entry stays with the payment provider.")}
                </dd>
              </div>
            </dl>
            <Link
              href="/legal/privacy"
              className="mt-4 inline-block text-sm text-primary underline"
            >
              {tr("Read the Privacy Policy")}
            </Link>
          </details>
          {(canHaveBlocks || initialBlocks) && (
            <div className="border-t border-border pt-4">
              <div className="settings-reference-row">
                <div>
                  <h4>{tr("Blocked agencies & people")}</h4>
                  <p>{tr("Manage the blocks you have created.")}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  aria-expanded={showBlocks}
                  onClick={() => setShowBlocks((value) => !value)}
                >
                  {showBlocks ? tr("Hide blocked list") : tr("Manage blocks")}
                </Button>
              </div>
              {showBlocks && <BlockedSubjectsPanel />}
            </div>
          )}
        </div>
      </section>
      <section className="settings-surface">
        <div className="settings-surface-head">
          <h3>{tr("Close your account")}</h3>
          <p>{tr("Review what closing your account means before continuing.")}</p>
        </div>
        <div className="settings-surface-body">
          <div className="settings-reference-row">
            <div>
              <h4>{tr("Delete account")}</h4>
              <p>
                {tr("Review your current rentals and the information retained under the Privacy Policy.")}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              aria-expanded={showClosure}
              onClick={() => setShowClosure((value) => !value)}
            >
              {showClosure ? tr("Hide review") : tr("Review closure")}
            </Button>
          </div>
          {showClosure && <ClosureReview />}
        </div>
      </section>
    </div>
  );
}
