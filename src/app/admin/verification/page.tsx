"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { AdditionalDocumentsAdmin } from "@/modules/verification/components/additional-documents-admin";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getApiErrorStatus } from "@/shared/api/errors";
import {
  useDownloadVerificationDocument,
  useRejectCustomer,
  useVerificationCustomer,
  useVerificationQueue,
  useVerifyCustomer,
} from "@/modules/verification/hooks/verification.hook";
import type {
  CustomerDocument,
  CustomerVerificationAdmin,
  CustomerVerificationStatus,
} from "@/shared/types/domain";
import { RoleGuard } from "@/shared/auth/guard";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Textarea } from "@/shared/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * /admin/verification — the customer identity/license review queue (ADR-0004).
 *
 * Admins pick a status filter (pending by default), open a customer to read
 * their license + view uploaded ID/license photos, then Verify or Reject with a
 * reason. Verifying an EXPIRED license is blocked server-side (400) — we mirror
 * that by disabling Verify and showing why. Every mutation invalidates the
 * verification subtree so the list and the open detail both refresh.
 */

type StatusFilter = CustomerVerificationStatus;

// Profile date-of-birth persistence can now create an unverified row before
// license submission. Additional requests remain independent of these filters.
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
  { value: "unverified", label: "Unverified" },
];

const DOC_TYPE_LABELS: Record<string, string> = {
  id_front: "ID — front",
  id_back: "ID — back",
  license_front: "License — front",
  license_back: "License — back",
};

/** ISO datetime → "Aug 1, 2026"; YYYY-MM-DD license dates render the same. */
function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function StatusBadge({ status }: { status: CustomerVerificationStatus }) {
  const tr = useTranslate();
  if (status === "verified") return <Badge variant="success">{tr("Verified")}</Badge>;
  if (status === "rejected")
    return <Badge variant="destructive">{tr("Rejected")}</Badge>;
  if (status === "pending") return <Badge variant="warning">{tr("Pending")}</Badge>;
  return <Badge variant="secondary">{tr("Unverified")}</Badge>;
}

export default function AdminVerificationPage() {
  const tr = useTranslate();
  return (
    <Suspense
      fallback={<LoadingState label={tr("Loading customer verification…")} />}
    >
      <AdminVerificationLink />
    </Suspense>
  );
}

function AdminVerificationLink() {
  const params = useSearchParams();
  const candidate = params.get("customerId");
  const customerId =
    candidate &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      candidate,
    )
      ? candidate
      : null;
  return (
    <AdminVerificationWorkspace
      key={customerId ?? "queue"}
      initialSelectedId={customerId}
    />
  );
}

function AdminVerificationWorkspace({
  initialSelectedId,
}: {
  initialSelectedId: string | null;
}) {
  const tr = useTranslate();
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId,
  );

  const listQuery = useVerificationQueue(status);

  const customers = listQuery.data ?? [];

  return (
    <RoleGuard allow={["platform_admin"]}>
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl text-foreground">
              {tr("Customer verification")}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {tr("Review customer identity + driver's license submissions, inspect their photos, then verify or reject each one.")}
            </p>
          </div>
          <div className="w-44 space-y-1.5">
            <Label htmlFor="status-filter" className="text-xs">
              {tr("Status")}
            </Label>
            <Select
              id="status-filter"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as StatusFilter);
                setSelectedId(null);
              }}
            >
              {STATUS_FILTERS.map((s) => (
                <option key={s.value} value={s.value}>
                  {tr(s.label)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,360px)_1fr]">
          {/* ── List ──────────────────────────────────────────────────── */}
          <div>
            {listQuery.isLoading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : listQuery.isError ? (
              <ErrorState
                title={tr("Could not load customers")}
                message={(listQuery.error as Error).message}
                onRetry={() => listQuery.refetch()}
              />
            ) : customers.length === 0 ? (
              <EmptyState
                title={tr("No {0} customers", status)}
                description={tr("Nothing to review here right now.")}
                className="py-12"
              />
            ) : (
              <ul className="space-y-3">
                {customers.map((c) => {
                  const selected = c.userId === selectedId;
                  return (
                    <li key={c.userId}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(c.userId)}
                        aria-current={selected}
                        className={cn(
                          "w-full rounded-[var(--radius-sm)] border px-3.5 py-3 text-left transition-colors",
                          selected
                            ? "border-primary bg-accent-soft"
                            : "border-border bg-surface hover:border-border-strong",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="min-w-0 truncate font-medium text-foreground">
                            {c.name}
                          </span>
                          <StatusBadge status={c.status} />
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {c.email}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            {c.documentCount}{" "}
                            {c.documentCount === 1 ? tr("photo") : tr("photos")}
                            {c.licenseExpired ? (
                              <Badge variant="destructive">
                                {tr("License expired")}
                              </Badge>
                            ) : null}
                          </span>
                          <span>{fmtDate(c.createdAt)}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* ── Detail ────────────────────────────────────────────────── */}
          <div>
            {selectedId ? (
              <div className="space-y-6">
                <CustomerDetail key={selectedId} userId={selectedId} />
                <Card>
                  <CardContent className="p-5">
                    <p className="mb-4 break-all text-xs text-muted-foreground">
                      {tr("Customer")}{" "}{selectedId}
                    </p>
                    <AdditionalDocumentsAdmin customerId={selectedId} />
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card>
                <CardContent className="py-16">
                  <p className="text-center text-sm text-muted-foreground">
                    {tr("Select a customer to review their license and photos.")}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </RoleGuard>
  );
}

function CustomerDetail({ userId }: { userId: string }) {
  const tr = useTranslate();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  const detailQuery = useVerificationCustomer(userId);

  // Both decision hooks invalidate every customers list (all filters) AND
  // this detail; closing the reject form is this page's own business.
  const verify = useVerifyCustomer(userId);
  const reject = useRejectCustomer(userId);

  const viewDoc = useDownloadVerificationDocument(userId);

  if (detailQuery.isLoading) {
    return (
      <Card>
        <CardContent className="p-5">
          <LoadingState label={tr("Loading customer…")} />
        </CardContent>
      </Card>
    );
  }
  if (detailQuery.isError) {
    if (getApiErrorStatus(detailQuery.error) === 404) {
      return (
        <Card>
          <CardContent className="p-5">
            <h2 className="font-medium">{tr("No license submission yet")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {tr("This customer has not submitted a driver's license. Additional document requests below are managed independently.")}
            </p>
          </CardContent>
        </Card>
      );
    }
    return (
      <ErrorState
        title={tr("Could not load customer")}
        message={(detailQuery.error as Error).message}
        onRetry={() => detailQuery.refetch()}
      />
    );
  }

  const c = detailQuery.data as CustomerVerificationAdmin;
  const busy = verify.isPending || reject.isPending;
  const licenseReady =
    Boolean(c.licenseNumber && c.licenseExpiry && c.dateOfBirth) &&
    !c.licenseExpired;

  const rows: { label: string; value: string | null; alert?: boolean }[] = [
    { label: tr("Name"), value: c.name },
    { label: tr("Email"), value: c.email },
    { label: tr("Date of birth"), value: fmtDate(c.dateOfBirth) },
    { label: tr("License number"), value: c.licenseNumber },
    {
      label: tr("License expiry"),
      value: fmtDate(c.licenseExpiry),
      alert: c.licenseExpired,
    },
  ];

  return (
    <Card>
      <CardContent className="space-y-6 p-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xl text-foreground">{c.name}</h2>
              <StatusBadge status={c.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{c.email}</p>
          </div>
          <span className="text-xs text-muted-foreground">
            {tr("Submitted")}{" "}{fmtDate(c.createdAt)}
          </span>
        </div>

        {/* Expired-license warning */}
        {c.licenseExpired ? (
          <div className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
            {tr("This driver's license is expired — it cannot be verified. Ask the customer to submit a valid license.")}
          </div>
        ) : null}

        {/* Details */}
        <section>
          <h3 className="text-sm font-semibold text-foreground">
            {tr("Identity & license")}
          </h3>
          <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {rows.map((row) => (
              <div key={row.label} className="space-y-0.5">
                <dt className="text-xs text-muted-foreground">{tr(row.label)}</dt>
                <dd
                  className={cn(
                    "text-sm",
                    row.alert ? "font-medium text-red-600" : "text-foreground",
                  )}
                >
                  {row.value || "—"}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Documents */}
        <section>
          <h3 className="text-sm font-semibold text-foreground">
            {tr("Photos")}{" "}
            <span className="font-normal text-muted-foreground">
              ({c.documents.length})
            </span>
          </h3>
          <div className="mt-3">
            {c.documents.length === 0 ? (
              <p className="rounded-[var(--radius-sm)] border border-dashed border-border bg-muted/40 px-3 py-4 text-sm text-muted-foreground">
                {tr("No photos were uploaded yet.")}
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-[var(--radius-sm)] border border-border">
                {c.documents.map((doc: CustomerDocument) => {
                  const loading =
                    viewDoc.isPending && viewDoc.variables === doc.id;
                  return (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm text-foreground">
                          {doc.filename}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {tr(DOC_TYPE_LABELS[doc.type] ?? doc.type)} ·{" "}
                          {fmtDate(doc.uploadedAt)}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        onClick={() =>
                          viewDoc.mutate(doc.id, {
                            onSuccess: (blob) => {
                              const url = URL.createObjectURL(blob);
                              window.open(url, "_blank", "noopener");
                              setTimeout(
                                () => URL.revokeObjectURL(url),
                                60_000,
                              );
                            },
                          })
                        }
                      >
                        {loading ? tr("Opening…") : tr("View")}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {viewDoc.isError ? (
              <p className="mt-2 text-sm text-destructive">
                {(viewDoc.error as Error).message}
              </p>
            ) : null}
          </div>
        </section>

        {/* Prior rejection reason */}
        {c.status === "rejected" && c.rejectionReason ? (
          <div className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3.5 py-3">
            <p className="text-xs font-medium text-red-800">{tr("Rejection reason")}</p>
            <p className="mt-0.5 text-sm text-red-700">{c.rejectionReason}</p>
          </div>
        ) : null}

        {/* Actions — verify/reject are available unless already verified. */}
        <section className="border-t border-border pt-5">
          {c.status !== "verified" ? (
            <div className="space-y-3">
              {!rejecting ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => verify.mutate()}
                    disabled={busy || !licenseReady}
                  >
                    {verify.isPending ? tr("Verifying…") : tr("Verify customer")}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      verify.reset();
                      setRejecting(true);
                    }}
                    disabled={busy}
                  >
                    {tr("Reject…")}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2 rounded-[var(--radius-sm)] border border-border bg-muted/40 p-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="reject-reason">{tr("Reason for rejection")}</Label>
                    <Textarea
                      id="reject-reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={tr("Explain what is missing or invalid (blurry photo, name mismatch, expired license…) so the customer can fix and re-submit.")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {tr("This reason is shown to the customer. A reason is required.")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="destructive"
                      disabled={reason.trim().length < 3 || reject.isPending}
                      onClick={() =>
                        reject.mutate(reason.trim(), {
                          onSuccess: () => {
                            setRejecting(false);
                            setReason("");
                          },
                        })
                      }
                    >
                      {reject.isPending ? tr("Rejecting…") : tr("Confirm rejection")}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={reject.isPending}
                      onClick={() => {
                        setRejecting(false);
                        setReason("");
                        reject.reset();
                      }}
                    >
                      {tr("Cancel")}
                    </Button>
                  </div>
                </div>
              )}

              {verify.isError ? (
                <p className="text-sm text-destructive">
                  {(verify.error as Error).message}
                </p>
              ) : null}
              {!licenseReady && (
                <p className="text-xs text-muted-foreground">
                  {tr("The customer must supply a valid license number, expiration date and date of birth before license verification.")}
                </p>
              )}
              {reject.isError ? (
                <p className="text-sm text-destructive">
                  {(reject.error as Error).message}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{tr("This customer is")}</span>
              <StatusBadge status={c.status} />
              <span>
                {tr("— rental eligibility is checked again for each booking.")}
              </span>
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
