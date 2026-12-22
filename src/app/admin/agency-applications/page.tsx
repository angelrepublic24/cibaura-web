"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";

import {
  useAdminApplication,
  useAdminApplications,
  useDownloadApplicationDocument,
  useRejectApplication,
  useRequestApplicationDocuments,
  useVerifyApplication,
} from "@/modules/admin/hooks/admin.hook";
import {
  CarDocumentsReview,
} from "@/modules/admin/components/car-documents-review";
import type {
  AgencyApplication,
  AgencyDocument,
} from "@/modules/agencies/types/agencies.types";
import type {
  AgencyKind,
  AgencyVerificationStatus,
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
import { formatIsoDate } from "@/shared/utils/dates";
import { Select } from "@/shared/components/ui/select";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Textarea } from "@/shared/components/ui/textarea";
import { cn } from "@/lib/utils";
/**
 * /admin/agency-applications — the platform KYC review queue (ADR-0004).
 *
 * Admins pick a status filter (pending by default), open an application to read
 * its full KYC block + view uploaded documents, then Verify or Reject with a
 * reason. Every mutation invalidates the applications subtree so the list and
 * the open detail both refresh. The /admin layout already gates platform_admin;
 * we wrap again defensively so this page renders nothing useful otherwise.
 *
 * Both supply personas land here (ADR-0009): businesses with their
 * registration + owner ID, and individual hosts with the cédula (front and
 * back) plus a registration document per car that is verified separately.
 */

type StatusFilter = Extract<
  AgencyVerificationStatus,
  "pending" | "verified" | "rejected"
>;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
];

const DOC_TYPE_LABELS: Record<string, string> = {
  business_registration: "Business registration",
  owner_id: "Owner ID — front",
  owner_id_back: "Owner ID — back",
  other: "Other",
};

function KindBadge({ kind }: { kind: AgencyKind }) {
  const tr = useTranslate();
  return kind === "individual" ? (
    <Badge variant="accent">{tr("Private host")}</Badge>
  ) : (
    <Badge variant="outline">{tr("Business")}</Badge>
  );
}

/** ISO datetime (createdAt/uploadedAt) → "Aug 1, 2026". */
function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function StatusBadge({ status }: { status: AgencyVerificationStatus }) {
  const tr = useTranslate();
  if (status === "verified")
    return <Badge variant="success">{tr("Verified")}</Badge>;
  if (status === "rejected")
    return <Badge variant="destructive">{tr("Rejected")}</Badge>;
  return <Badge variant="warning">{tr("Pending")}</Badge>;
}

export default function AdminAgencyApplicationsPage() {
  const tr = useTranslate();
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const listQuery = useAdminApplications(status);

  const applications = listQuery.data ?? [];

  return (
    <RoleGuard allow={["platform_admin"]}>
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl text-foreground">
              {tr("Agency applications")}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {tr("Review agency KYC submissions, inspect their documents, then verify or reject each application.")}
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
                title={tr("Could not load applications")}
                message={(listQuery.error as Error).message}
                onRetry={() => listQuery.refetch()}
              />
            ) : applications.length === 0 ? (
              <EmptyState
                title={tr("No {0} applications", status)}
                description={tr("Nothing to review here right now.")}
                className="py-12"
              />
            ) : (
              <ul className="space-y-3">
                {applications.map((app) => {
                  const selected = app.id === selectedId;
                  return (
                    <li key={app.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(app.id)}
                        aria-current={selected}
                        className={cn(
                          "w-full rounded-[var(--radius-sm)] border px-3.5 py-3 text-left transition-colors",
                          selected
                            ? "border-primary bg-accent-soft"
                            : "border-border bg-surface hover:border-border-strong",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-foreground">
                            {app.name}
                          </span>
                          <StatusBadge status={app.verificationStatus} />
                        </div>
                        <div className="mt-1.5">
                          <KindBadge kind={app.kind} />
                        </div>
                        <dl className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                          <div className="flex gap-1">
                            <dt className="shrink-0">{tr("Legal name:")}</dt>
                            <dd className="text-foreground/80">
                              {app.kyc.legalName || "—"}
                            </dd>
                          </div>
                          <div className="flex gap-1">
                            <dt className="shrink-0">{tr("Tax ID:")}</dt>
                            <dd className="text-foreground/80">
                              {app.kyc.taxId || "—"}
                            </dd>
                          </div>
                        </dl>
                        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            {app.documentCount}{" "}
                            {app.documentCount === 1 ? tr("document") : tr("documents")}
                            {app.carDocumentsPending > 0
                              ? " " + tr("· {0} car doc{1} pending", app.carDocumentsPending, app.carDocumentsPending === 1 ? "" : "s")
                              : ""}
                          </span>
                          <span>{fmtDate(app.createdAt)}</span>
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
              // key remounts the detail per selection, resetting reject/reason state.
              <ApplicationDetail key={selectedId} id={selectedId} />
            ) : (
              <Card>
                <CardContent className="py-16">
                  <p className="text-center text-sm text-muted-foreground">
                    {tr("Select an application to review its KYC details and documents.")}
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

function ApplicationDetail({ id }: { id: string }) {
  const tr = useTranslate();
  /*
   * WHICH PANEL IS OPEN, as one value rather than a boolean per panel.
   *
   * Review has three moves now — approve, ask, refuse — and a second
   * `requesting` flag beside `rejecting` would make "both true" a state the
   * types allow and the screen cannot render.
   */
  const [openPanel, setOpenPanel] = useState<"none" | "reject" | "request">(
    "none",
  );
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const closePanel = () => {
    setOpenPanel("none");
    setReason("");
    setNote("");
  };

  const detailQuery = useAdminApplication(id);

  // Each hook refreshes every applications list (all filters) AND this
  // detail; closing the open panel is this screen's own business.
  const verify = useVerifyApplication();
  const rejectApplication = useRejectApplication();
  const requestApplicationDocuments = useRequestApplicationDocuments();
  const download = useDownloadApplicationDocument();

  const reject = {
    isPending: rejectApplication.isPending,
    error: rejectApplication.error,
    mutate: () =>
      rejectApplication.mutate(
        { id, reason: reason.trim() },
        { onSuccess: closePanel },
      ),
  };

  const requestDocuments = {
    isPending: requestApplicationDocuments.isPending,
    error: requestApplicationDocuments.error,
    mutate: () =>
      requestApplicationDocuments.mutate(
        { id, note: note.trim() },
        { onSuccess: closePanel },
      ),
  };

  const viewDoc = {
    isPending: download.isPending,
    error: download.error,
    variables: download.variables,
    mutate: (docId: string) =>
      download.mutate(
        { agencyId: id, docId },
        {
          onSuccess: (blob) => {
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank", "noopener");
            // Revoke later so the opened tab has time to load the bytes.
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
          },
        },
      ),
  };

  if (detailQuery.isLoading) {
    return (
      <Card>
        <CardContent className="p-5">
          <LoadingState label={tr("Loading application…")} />
        </CardContent>
      </Card>
    );
  }
  if (detailQuery.isError) {
    return (
      <ErrorState
        title={tr("Could not load application")}
        message={(detailQuery.error as Error).message}
        onRetry={() => detailQuery.refetch()}
      />
    );
  }

  const app = detailQuery.data as AgencyApplication;
  const busy =
    verify.isPending || reject.isPending || requestDocuments.isPending;

  const individual = app.kind === "individual";
  const kycRows: { label: string; value: string | null }[] = [
    { label: individual ? tr("Full name") : tr("Legal name"), value: app.kyc.legalName },
    ...(individual ? [] : [{ label: tr("Tax ID"), value: app.kyc.taxId }]),
    { label: tr("Owner name"), value: app.kyc.ownerName },
    {
      label: individual ? "Cédula" : tr("Owner ID number"),
      value: app.kyc.ownerIdNumber,
    },
    { label: tr("Identity document type"), value: app.kyc.ownerIdType },
    { label: tr("Issuing country / region"), value: app.kyc.ownerIdIssuer },
    { label: tr("Phone"), value: app.kyc.phone },
    { label: individual ? tr("Home address (pickup)") : tr("Address"), value: app.kyc.address },
  ];

  return (
    <Card>
      <CardContent className="space-y-6 p-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl text-foreground">
                {app.name}
              </h2>
              <StatusBadge status={app.verificationStatus} />
              <KindBadge kind={app.kind} />
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">/{app.slug}</p>
          </div>
          <span className="text-xs text-muted-foreground">
            {tr("Applied")}{" "}{fmtDate(app.createdAt)}
          </span>
        </div>

        {app.description ? (
          <p className="text-sm text-foreground">{app.description}</p>
        ) : null}

        {/* KYC block */}
        <section>
          <h3 className="text-sm font-semibold text-foreground">
            {tr("KYC details")}
          </h3>
          <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {kycRows.map((row) => (
              <div key={row.label} className="space-y-0.5">
                <dt className="text-xs text-muted-foreground">{tr(row.label)}</dt>
                <dd className="text-sm text-foreground">{row.value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Documents */}
        <section>
          <h3 className="text-sm font-semibold text-foreground">
            {tr("Documents")}{" "}
            <span className="font-normal text-muted-foreground">
              ({app.documents.length})
            </span>
          </h3>
          <div className="mt-3">
            {app.documents.length === 0 ? (
              <p className="rounded-[var(--radius-sm)] border border-dashed border-border bg-muted/40 px-3 py-4 text-sm text-muted-foreground">
                {tr("No documents were uploaded with this application.")}
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-[var(--radius-sm)] border border-border">
                {app.documents.map((doc: AgencyDocument) => {
                  const loading =
                    viewDoc.isPending && viewDoc.variables?.docId === doc.id;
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
                        onClick={() => viewDoc.mutate(doc.id)}
                      >
                        {loading ? tr("Opening…") : tr("View")}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {viewDoc.error ? (
              <p className="mt-2 text-sm text-destructive">
                {viewDoc.error.message}
              </p>
            ) : null}
          </div>
        </section>

        {/* Per-car registration documents (ADR-0009) — verified one by one. */}
        <CarDocumentsReview agencyId={app.id} />

        {/* Prior decision reason (if any) */}
        {app.verificationStatus === "rejected" && app.verificationReason ? (
          <div className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3.5 py-3">
            <p className="text-xs font-medium text-red-800">
              {tr("Rejection reason")}
            </p>
            <p className="mt-0.5 text-sm text-red-700">
              {app.verificationReason}
            </p>
          </div>
        ) : null}

        {/* What we already asked for, and when — so a reviewer picking the
            application back up knows whether the host has answered yet. */}
        {app.documentsRequested ? (
          <div className="rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-3.5 py-3">
            <p className="text-xs font-medium text-amber-900">
              {tr("Waiting on the applicant since")}{" "}
              {formatIsoDate(app.documentsRequested.requestedAt.slice(0, 10), tr.language)}
            </p>
            <p className="mt-0.5 text-sm text-amber-800">
              {app.documentsRequested.note}
            </p>
          </div>
        ) : null}

        {/* Actions */}
        <section className="border-t border-border pt-5">
          {app.verificationStatus === "pending" ? (
            <div className="space-y-3">
              {openPanel === "none" ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => verify.mutate(id)}
                    disabled={busy}
                  >
                    {verify.isPending ? tr("Verifying…") : tr("Verify agency")}
                  </Button>
                  {/* The move that was missing. A blurry cédula is not
                      grounds for rejection, and it was the only answer the
                      screen offered. */}
                  <Button
                    variant="outline"
                    onClick={() => {
                      verify.reset();
                      setOpenPanel("request");
                    }}
                    disabled={busy}
                  >
                    {app.documentsRequested
                      ? tr("Ask for something else…")
                      : tr("Ask for documents…")}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      verify.reset();
                      setOpenPanel("reject");
                    }}
                    disabled={busy}
                  >
                    {tr("Reject…")}
                  </Button>
                </div>
              ) : openPanel === "request" ? (
                <div className="space-y-2 rounded-[var(--radius-sm)] border border-border bg-muted/40 p-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="request-note">{tr("What do you need?")}</Label>
                    <Textarea
                      id="request-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={tr("The back of the cédula is cut off — send a photo of the whole card…")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {tr("Emailed to the applicant and shown in their onboarding, word for word. Name the document and what is wrong with it — the application stays open either way.")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      disabled={
                        note.trim().length < 10 || requestDocuments.isPending
                      }
                      onClick={() => requestDocuments.mutate()}
                    >
                      {requestDocuments.isPending
                        ? tr("Sending…")
                        : tr("Send the request")}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={requestDocuments.isPending}
                      onClick={() => {
                        closePanel();
                      }}
                    >
                      {tr("Cancel")}
                    </Button>
                  </div>
                  {requestDocuments.error ? (
                    <p className="text-sm text-destructive">
                      {requestDocuments.error.message}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2 rounded-[var(--radius-sm)] border border-border bg-muted/40 p-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="reject-reason">{tr("Reason for rejection")}</Label>
                    <Textarea
                      id="reject-reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={tr("Explain what is missing or invalid so the agency can fix and re-apply…")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {tr("This reason is shown to the agency. A reason is required.")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="destructive"
                      disabled={reason.trim().length < 3 || reject.isPending}
                      onClick={() => reject.mutate()}
                    >
                      {reject.isPending ? tr("Rejecting…") : tr("Confirm rejection")}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={reject.isPending}
                      onClick={() => {
                        closePanel();
                      }}
                    >
                      {tr("Cancel")}
                    </Button>
                  </div>
                </div>
              )}

              {verify.error ? (
                <p className="text-sm text-destructive">
                  {verify.error.message}
                </p>
              ) : null}
              {reject.error ? (
                <p className="text-sm text-destructive">
                  {reject.error.message}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{tr("This application is")}</span>
              <StatusBadge status={app.verificationStatus} />
              <span>{tr("— no further action is needed.")}</span>
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
