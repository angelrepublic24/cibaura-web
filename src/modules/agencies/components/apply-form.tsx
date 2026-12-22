"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { FilePenLine } from "lucide-react";
import {
  applyKeys,
  useApplyAgency,
  useMyAgencyDocuments,
} from "@/modules/agencies/hooks/agencies.hook";
import type {
  AgencyApplication,
  ApplyAgencyInput,
} from "@/modules/agencies/types/agencies.types";
import { useHostAgreement } from "@/modules/agency/hooks/agency.hook";
import {
  AgencyDocumentUploader,
  agencyDocumentTypeLabel,
  formatUploadedDate,
  type RequiredAgencyDocument,
} from "@/modules/agencies/components/agency-document-uploader";
import {
  HostAgreementSigner,
  HostAgreementSignedSummary,
} from "@/modules/agencies/components/host-agreement-signer";
import type { AgencyVerificationStatus } from "@/shared/types/domain";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { useCities, useCountries } from "@/modules/catalog/hooks/catalog.hook";
import { applyAgencyInputSchema } from "@/modules/agencies/schema/agencies.schema";
import { SUPPORT_EMAIL } from "@/shared/config/support";
import { Select } from "@/shared/components/ui/select";
import { Textarea } from "@/shared/components/ui/textarea";
/**
 * The three-step "apply as an agency" flow for a signed-in customer.
 *
 *   Step 1 (form)      -> useApplyAgency() submits the KYC application.
 *   Step 2 (documents) -> uploads business_registration + owner_id.
 *   Step 3 (agreement) -> signs the host agreement (ADR-0010) — required
 *                         before any car can be published.
 *
 * The server is the real authority — it re-validates every field and every
 * upload. This component only shapes input and surfaces the exact server
 * error (`e.message`) on failure.
 *
 * On a return visit (application already submitted) the applicant's documents
 * come back non-empty, so we skip the form and land them on the documents /
 * pending step, with the agreement status shown alongside.
 */

type Step = "form" | "documents" | "agreement";

const REQUIRED_DOCS: RequiredAgencyDocument[] = [
  {
    type: "business_registration",
    label: "Business registration",
    hint: "Mercantile registry / incorporation document (or your RNC certificate).",
  },
  {
    type: "owner_id",
    label: "Owner ID",
    hint: "Government-issued ID of the owner named above.",
  },
];

function StatusBadge({ status }: { status: AgencyVerificationStatus }) {
  const tr = useTranslate();
  if (status === "verified") return <Badge variant="success">{tr("Verified")}</Badge>;
  if (status === "rejected")
    return <Badge variant="destructive">{tr("Rejected")}</Badge>;
  return <Badge variant="warning">{tr("Pending review")}</Badge>;
}

export function ApplyForm({
  alreadyApplied = false,
  status,
}: {
  /** The caller already owns a PENDING agency → skip the form, land straight
   *  on the documents step so they can (re)upload while under review.
   *  Rejection is terminal (the backend 403s uploads): rejected/suspended
   *  owners never reach this form — /become-agency shows the access-revoked
   *  state instead. */
  alreadyApplied?: boolean;
  status?: AgencyVerificationStatus;
} = {}) {
  const tr = useTranslate();
  const qc = useQueryClient();

  const [step, setStep] = useState<Step>(alreadyApplied ? "documents" : "form");
  const [application, setApplication] = useState<AgencyApplication | null>(
    null,
  );
  const isMember = alreadyApplied || application !== null;

  // Application form fields (controlled — keeps validation simple).
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [legalName, setLegalName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerIdNumber, setOwnerIdNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  const [submitted, setSubmitted] = useState(false);
  const [countryCode, setCountryCode] = useState("DO");
  const [cityId, setCityId] = useState("");
  const countriesQuery = useCountries();
  const citiesQuery = useCities(countryCode);

  const documentsQuery = useMyAgencyDocuments();

  // Host agreement status — only meaningful once the agency exists.
  const agreementQuery = useHostAgreement(isMember);
  const agreementSigned =
    agreementQuery.isSuccess &&
    agreementQuery.data.signed !== null &&
    !agreementQuery.data.resignRequired;

  // If they already applied on a previous visit their documents come back
  // non-empty — jump straight to the documents / pending step. Errors here are
  // ignored (a brand-new applicant may legitimately have no document record).
  useEffect(() => {
    if (
      step === "form" &&
      !application &&
      documentsQuery.isSuccess &&
      documentsQuery.data.length > 0
    ) {
      setStep("documents");
    }
  }, [step, application, documentsQuery.isSuccess, documentsQuery.data]);

  const apply = useApplyAgency();

  function submitApplication(input: ApplyAgencyInput) {
    apply.mutate(input, {
      onSuccess: (app) => {
        setApplication(app);
        setStep("documents");
        qc.invalidateQueries({ queryKey: applyKeys.myDocuments() });
      },
    });
  }

  const v = {
    name: name.trim(),
    description: description.trim() || undefined,
    legalName: legalName.trim(),
    taxId: taxId.trim(),
    ownerName: ownerName.trim(),
    ownerIdNumber: ownerIdNumber.trim(),
    phone: phone.trim(),
    cityId,
    address: address.trim(),
  };
  const parsedApplication = applyAgencyInputSchema.safeParse(v);
  const ready =
    parsedApplication.success &&
    citiesQuery.isSuccess &&
    citiesQuery.data.some((city) => city.id === cityId);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!ready || apply.isPending) return;
    if (parsedApplication.success) submitApplication(parsedApplication.data);
  }

  const docs = documentsQuery.data ?? [];
  const requiredUploaded = REQUIRED_DOCS.every((r) =>
    docs.some((d) => d.type === r.type),
  );
  // For a returning owner (alreadyApplied) `application` is null, so fall back
  // to the status passed by the page (from the agency session).
  const effectiveStatus: AgencyVerificationStatus =
    application?.verificationStatus ?? status ?? "pending";

  // ── Step indicator ─────────────────────────────────────────────────────
  const steps: { key: Step; label: string }[] = [
    { key: "form", label: tr("Your details") },
    { key: "documents", label: tr("Documents") },
    { key: "agreement", label: tr("Host agreement") },
  ];
  const stepIndex = steps.findIndex((s) => s.key === step);

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap items-center gap-3 text-sm">
        {steps.map((s, i) => {
          const active = s.key === step;
          const done =
            i < stepIndex || (s.key === "agreement" && agreementSigned);
          return (
            <li key={s.key} className="flex items-center gap-3">
              <span className="flex items-center gap-2">
                <span
                  className={
                    "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold " +
                    (active
                      ? "bg-primary text-primary-foreground"
                      : done
                        ? "bg-success-soft text-success"
                        : "bg-muted text-muted-foreground")
                  }
                >
                  {done && !active ? "✓" : i + 1}
                </span>
                <span
                  className={
                    active
                      ? "font-medium text-foreground"
                      : "text-muted-foreground"
                  }
                >
                  {tr(s.label)}
                </span>
              </span>
              {i < steps.length - 1 ? (
                <span className="h-px w-6 bg-border" aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ol>

      {step === "form" ? (
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-base">
              {tr("Agency application")}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {tr("These details are used to verify your business. Fields are required unless marked optional.")}
            </p>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={submit}>
              {/* About the agency (public-facing) */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="apply-name">{tr("Agency name")}</Label>
                  <Input
                    id="apply-name"
                    required
                    minLength={2}
                    maxLength={160}
                    placeholder={tr("e.g. Cibao Rentals")}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="organization"
                  />
                  <p className="text-xs text-muted-foreground">
                    {tr("Shown to renters on your storefront.")}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="apply-description">
                    {tr("Short description (optional)")}
                  </Label>
                  <Textarea
                    id="apply-description"
                    maxLength={2000}
                    placeholder={tr("A sentence or two about your agency and where you operate.")}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>

              <div className="h-px bg-border" />

              {/* Legal & owner details (private KYC) */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="apply-legal-name">{tr("Legal name")}</Label>
                  <Input
                    id="apply-legal-name"
                    required
                    minLength={2}
                    maxLength={200}
                    placeholder={tr("Registered company name")}
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="apply-tax-id">{tr("Tax ID (RNC / NIT)")}</Label>
                  <Input
                    id="apply-tax-id"
                    required
                    minLength={3}
                    maxLength={40}
                    placeholder={tr("e.g. 1-01-12345-6")}
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="apply-owner-name">{tr("Owner name")}</Label>
                  <Input
                    id="apply-owner-name"
                    required
                    minLength={2}
                    maxLength={200}
                    placeholder={tr("Full legal name of the owner")}
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    autoComplete="name"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="apply-owner-id">{tr("Owner ID number")}</Label>
                  <Input
                    id="apply-owner-id"
                    required
                    minLength={3}
                    maxLength={40}
                    placeholder={tr("Cédula / passport number")}
                    value={ownerIdNumber}
                    onChange={(e) => setOwnerIdNumber(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="apply-phone">{tr("Phone")}</Label>
                  <Input
                    id="apply-phone"
                    required
                    minLength={5}
                    maxLength={32}
                    type="tel"
                    placeholder={tr("e.g. +1 809 555 0100")}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    autoComplete="tel"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="apply-country">{tr("Country")}</Label>
                  <Select
                    id="apply-country"
                    value={countryCode}
                    onChange={(event) => {
                      setCountryCode(event.target.value);
                      setCityId("");
                    }}
                  >
                    <option value="DO">{tr("Dominican Republic")}</option>
                    {(countriesQuery.data ?? [])
                      .filter((country) => country.code !== "DO")
                      .map((country) => (
                        <option key={country.id} value={country.code}>
                          {country.name}
                        </option>
                      ))}
                  </Select>
                  {countriesQuery.isError ? (
                    <button
                      type="button"
                      className="text-sm text-primary underline"
                      onClick={() => countriesQuery.refetch()}
                    >
                      {tr("Could not load other countries. Try again")}
                    </button>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="apply-city">{tr("City")}</Label>
                  <Select
                    id="apply-city"
                    value={cityId}
                    required
                    disabled={citiesQuery.isLoading || citiesQuery.isError}
                    onChange={(event) => setCityId(event.target.value)}
                  >
                    <option value="">
                      {citiesQuery.isLoading
                        ? tr("Loading cities...")
                        : citiesQuery.isError
                          ? tr("Cities unavailable")
                          : tr("Select your city")}
                    </option>
                    {(citiesQuery.data ?? []).map((city) => (
                      <option key={city.id} value={city.id}>
                        {city.name}
                      </option>
                    ))}
                  </Select>
                  {citiesQuery.isError ? (
                    <button
                      type="button"
                      className="text-sm text-primary underline"
                      onClick={() => citiesQuery.refetch()}
                    >
                      {tr("Could not load cities. Try again")}
                    </button>
                  ) : null}
                  {citiesQuery.isSuccess && citiesQuery.data.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {tr("No cities available in this country yet.")}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {tr("Can't find your city? Write to")}{" "}
                    <a
                      className="text-primary underline"
                      href={`mailto:${SUPPORT_EMAIL}`}
                    >
                      {SUPPORT_EMAIL}
                    </a>{" "}
                    {tr("with your city and country so we can help.")}
                  </p>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="apply-address">{tr("Business address")}</Label>
                  <Input
                    id="apply-address"
                    required
                    minLength={5}
                    maxLength={300}
                    placeholder={tr("Street and building number")}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    autoComplete="street-address"
                  />
                </div>
              </div>

              <p className="text-sm text-muted-foreground">
                {tr("We will create your main pickup branch at this address. You can edit it in Branches.")}
              </p>

              {submitted && !parsedApplication.success ? (
                <p role="alert" className="text-sm text-destructive">
                  {tr("Check the required details and select your city. Names need at least 2 characters; tax and ID numbers 3; phone and address 5. Phone numbers can have up to 32 characters.")}
                </p>
              ) : null}
              {apply.isError ? (
                <p className="text-sm text-destructive">
                  {(apply.error as Error).message}
                </p>
              ) : null}

              <div className="flex items-center gap-3">
                <Button type="submit" disabled={apply.isPending}>
                  {apply.isPending ? tr("Submitting…") : tr("Submit application")}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {tr("Next: upload your documents.")}
                </p>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : step === "documents" ? (
        <div className="space-y-6">
          {/* Pending / status banner */}
          <Card className="border-accent-soft-foreground/15 bg-accent-soft">
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg text-accent-soft-foreground">
                    {tr("Application submitted — pending review")}
                  </h2>
                  <p className="mt-1 text-sm text-accent-soft-foreground/80">
                    {tr("Upload the documents below to help us verify your agency faster. You can add them now or come back to this page any time — your progress is saved.")}
                  </p>
                </div>
                <StatusBadge status={effectiveStatus} />
              </div>
            </CardContent>
          </Card>

          {/* Uploaders */}
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-base">
                {tr("Required documents")}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {tr("Upload a clear photo or PDF of each.")}
              </p>
            </CardHeader>
            <CardContent>
              <AgencyDocumentUploader
                required={REQUIRED_DOCS}
                existing={docs}
              />
            </CardContent>
          </Card>

          {/* Uploaded documents list */}
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-base">
                {tr("Your documents")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {documentsQuery.isLoading ? (
                <LoadingState label={tr("Loading documents…")} className="py-8" />
              ) : documentsQuery.isError ? (
                <ErrorState
                  title={tr("Could not load documents")}
                  message={(documentsQuery.error as Error).message}
                  onRetry={() => documentsQuery.refetch()}
                />
              ) : docs.length === 0 ? (
                <EmptyState
                  title={tr("No documents uploaded yet")}
                  description={tr("Add your business registration and owner ID above.")}
                  className="py-10"
                />
              ) : (
                <ul className="divide-y divide-border rounded-[var(--radius-sm)] border border-border">
                  {docs.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {d.filename}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {agencyDocumentTypeLabel(d.type)} ·{" "}
                          {formatUploadedDate(d.uploadedAt)}
                        </p>
                      </div>
                      <Badge variant="secondary">{d.contentType}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Host agreement hand-off */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium text-foreground">
                  <FilePenLine className="h-4 w-4 text-primary" />
                  {tr("Host agreement")}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {agreementSigned
                    ? tr("Signed — nothing else to do here.")
                    : tr("Sign the platform's host agreement now. Once verified, you can finish preparing and activate each eligible car.")}
                </p>
              </div>
              {agreementSigned ? (
                <Badge variant="success">{tr("Signed")}</Badge>
              ) : (
                <Button onClick={() => setStep("agreement")}>
                  {requiredUploaded ? tr("Continue") : tr("Sign now")}
                </Button>
              )}
            </CardContent>
          </Card>

          <p className="text-sm text-muted-foreground">
            {tr("We'll notify you once your agency has been reviewed. Once verified, you'll get access to the agency dashboard to add your cars.")}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-base">
                {tr("Host agreement")}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {tr("The association agreement between you and the platform: what you commit to as a host, how bookings, deposits, cancellations and payouts work. Read it, type your name and sign.")}
              </p>
            </CardHeader>
            <CardContent>
              {agreementSigned && agreementQuery.data?.signed ? (
                <HostAgreementSignedSummary
                  document={agreementQuery.data.signed}
                />
              ) : (
                <HostAgreementSigner />
              )}
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => setStep("documents")}>
              {tr("Back to documents")}
            </Button>
            {agreementSigned ? (
              <p className="text-sm text-muted-foreground">
                {tr("You're all set. We'll email you once your agency is verified — you can also check the")}{" "}
                <Link href="/agency" className="text-primary underline">
                  {tr("dashboard")}
                </Link>
                .
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
