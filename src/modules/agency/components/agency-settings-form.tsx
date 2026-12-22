"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Image as ImageIcon, Landmark, Upload } from "lucide-react";
import {
  useUpdateAgencySettings,
  useUploadBranding,
} from "@/modules/agency/hooks/agency.hook";
import type { UpdateAgencySettingsInput } from "@/modules/agency/types/agency.types";
import type { AgencySettings } from "@/shared/types/domain";
import { getErrorMessage } from "@/shared/api/errors";
import {
  centsToWholeUnitsInput,
  formatMoneyCents,
  wholeUnitsToCents,
} from "@/shared/utils/money";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Dialog } from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";
import { Textarea } from "@/shared/components/ui/textarea";

/** Bounds mirrored from the backend `UpdateAgencySettingsDto`. */
const NAME_MAX = 160;
const DESCRIPTION_MAX = 2000;
const LOGO_URL_MAX = 500;
const BANNER_URL_MAX = 500;
/** Client mirror of the backend branding upload allowlist + size cap. */
const BRANDING_ACCEPT = "image/jpeg,image/png,image/webp";
const BRANDING_MAX_BYTES = 5 * 1024 * 1024;
// The desktop profile crops to 4:1. This is guidance, never an upload limit.
const BANNER_TARGET_WIDTH = 1920;
const CONDITIONS_MAX = 4000;
const DEPOSIT_NOTE_MAX = 1000;
const MIN_DRIVER_AGE_MIN = 18;
const MIN_DRIVER_AGE_MAX = 30;
const DEFAULT_DEPOSIT_MAX_CENTS = 500_000;
const AMOUNT_REGEX = /^\d+(\.\d{1,2})?$/;

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter the agency name")
    .max(NAME_MAX, `At most ${NAME_MAX} characters`),
  description: z
    .string()
    .trim()
    .max(DESCRIPTION_MAX, `At most ${DESCRIPTION_MAX} characters`),
  logoUrl: z.union([
    z.literal(""),
    z.url("Enter a full URL (https://…)").max(LOGO_URL_MAX, "URL too long"),
  ]),
  bannerUrl: z.union([
    z.literal(""),
    z.url("Enter a full URL (https://…)").max(BANNER_URL_MAX, "URL too long"),
  ]),
  rentalConditions: z
    .string()
    .trim()
    .max(CONDITIONS_MAX, `At most ${CONDITIONS_MAX} characters`),
  minDriverAge: z
    .string()
    .regex(/^\d{2}$/, "Enter an age")
    .refine(
      (v) =>
        Number(v) >= MIN_DRIVER_AGE_MIN && Number(v) <= MIN_DRIVER_AGE_MAX,
      `Between ${MIN_DRIVER_AGE_MIN} and ${MIN_DRIVER_AGE_MAX}`,
    ),
  depositNote: z
    .string()
    .trim()
    .max(DEPOSIT_NOTE_MAX, `At most ${DEPOSIT_NOTE_MAX} characters`),
  /** Empty = no agency default; a car that inherits then asks for nothing. */
  defaultDeposit: z.union([
    z.literal(""),
    z
      .string()
      .trim()
      .regex(AMOUNT_REGEX, "Enter an amount, e.g. 200 or 200.50")
      .refine(
        (value) => wholeUnitsToCents(Number(value)) <= DEFAULT_DEPOSIT_MAX_CENTS,
        `At most ${formatMoneyCents(DEFAULT_DEPOSIT_MAX_CENTS)}`,
      ),
  ]),
});
type ProfileFormValues = z.infer<typeof profileSchema>;

function profileDefaults(settings: AgencySettings): ProfileFormValues {
  return {
    name: settings.name,
    description: settings.description ?? "",
    logoUrl: settings.logoUrl ?? "",
    bannerUrl: settings.bannerUrl ?? "",
    rentalConditions: settings.rentalConditions ?? "",
    minDriverAge: String(settings.minDriverAge),
    depositNote: settings.depositNote ?? "",
    defaultDeposit:
      settings.defaultDepositCents === null
        ? ""
        : centsToWholeUnitsInput(settings.defaultDepositCents),
  };
}

/**
 * The module hook owns the cache (it writes the saved settings back and
 * refreshes the session); this wrapper only adds the per-section callback
 * each form block wants.
 */
function useSaveSettings(onSaved?: () => void) {
  const save = useUpdateAgencySettings();
  return {
    isPending: save.isPending,
    error: save.error,
    mutate: (
      input: UpdateAgencySettingsInput,
      options?: { onSuccess?: (settings: AgencySettings) => void },
    ) =>
      save.mutate(input, {
        onSuccess: (settings) => {
          options?.onSuccess?.(settings);
          onSaved?.();
        },
      }),
  };
}

/** Key by URL so the previous image's dimensions and errors never carry over. */
function BrandingPreview({
  src,
  show,
  className,
  placeholder,
  showResolution = false,
}: {
  src: string;
  show: boolean;
  className: string;
  placeholder: React.ReactNode;
  showResolution?: boolean;
}) {
  const tr = useTranslate();
  const [size, setSize] = useState<{ width: number; height: number } | "failed" | null>(null);
  if (!show || size === "failed") return <>{placeholder}</>;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        onError={() => setSize("failed")}
        onLoad={({ currentTarget }) => {
          if (showResolution) {
            setSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight });
          }
        }}
        className={className}
      />
      {showResolution && size && (
        <div role="status" className="flex flex-wrap gap-x-3 gap-y-1 bg-muted px-3 py-2 text-xs">
          <span className="font-medium tabular-nums">{size.width} × {size.height} px</span>
          {(size.width < BANNER_TARGET_WIDTH || size.height < BANNER_TARGET_WIDTH / 4) && (
            <span className="text-muted-foreground">
              {tr("This cover may look blurry on large screens.")}
            </span>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Profile + rental conditions. Saved as one PATCH; the whole form re-seeds
 * from the server response so what you see is what was stored (e.g. an
 * empty conditions box comes back as `null`).
 */
export function AgencyProfileForm({ settings }: { settings: AgencySettings }) {
  const tr = useTranslate();
  const [saved, setSaved] = useState(false);
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: profileDefaults(settings),
  });
  const mutation = useSaveSettings(() => setSaved(true));
  const errors = form.formState.errors;

  function submit(values: ProfileFormValues) {
    setSaved(false);
    mutation.mutate(
      {
        name: values.name,
        description: values.description,
        // An emptied logo/banner field REMOVES it (`null` on the wire — the
        // DTO only validates a URL when a string is present).
        logoUrl: values.logoUrl || null,
        bannerUrl: values.bannerUrl || null,
        rentalConditions: values.rentalConditions,
        minDriverAge: Number(values.minDriverAge),
        depositNote: values.depositNote,
        // An emptied box CLEARS the default (`null` on the wire); a typed
        // "0" is the different, deliberate "my agency charges none".
        defaultDepositCents:
          values.defaultDeposit === ""
            ? null
            : wholeUnitsToCents(Number(values.defaultDeposit)),
      },
      { onSuccess: (next) => form.reset(profileDefaults(next)) },
    );
  }

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // The hook writes the returned settings into the cache and refreshes the
  // session; re-seeding the url FIELDS is this form's own business.
  const upload = useUploadBranding();
  const pickUpload = (input: { kind: "logo" | "banner"; file: File }) =>
    upload.mutate(input, {
      onSuccess: (next) => {
        // So the stored image shows AND a later Save (empty field = remove)
        // does not wipe what was just uploaded.
        form.setValue("logoUrl", next.logoUrl ?? "", { shouldDirty: false });
        form.setValue("bannerUrl", next.bannerUrl ?? "", {
          shouldDirty: false,
        });
      },
    });

  function pickBranding(kind: "logo" | "banner", file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    if (!BRANDING_ACCEPT.split(",").includes(file.type)) {
      setUploadError("Use a JPEG, PNG or WEBP image.");
      return;
    }
    if (file.size > BRANDING_MAX_BYTES) {
      setUploadError("Image must be 5 MB or smaller.");
      return;
    }
    pickUpload({ kind, file });
  }
  const uploadingKind = upload.isPending
    ? (upload.variables?.kind ?? null)
    : null;

  const logoUrl = form.watch("logoUrl");
  const bannerUrl = form.watch("bannerUrl");

  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{tr("Profile")}</CardTitle>
          <CardDescription>
            {tr("How your agency appears on its storefront and on every car page.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="st-name">{tr("Agency name")}</Label>
            <Input
              id="st-name"
              maxLength={NAME_MAX}
              aria-invalid={!!errors.name}
              {...form.register("name")}
            />
            {errors.name ? (
              <p className="text-sm text-destructive">{tr(errors.name.message)}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="st-description">{tr("Description")}</Label>
            <Textarea
              id="st-description"
              placeholder={tr("Tell customers who you are, where you operate and what makes your fleet different.")}
              maxLength={DESCRIPTION_MAX}
              aria-invalid={!!errors.description}
              {...form.register("description")}
            />
            {errors.description ? (
              <p className="text-sm text-destructive">
                {tr(errors.description.message)}
              </p>
            ) : null}
          </div>

          {/* ---- Branding: logo + storefront banner. Upload a file (stored
               by Cibaura) or paste an external URL; an empty field removes it. */}
          <div className="space-y-5">
            <input
              ref={logoInputRef}
              type="file"
              accept={BRANDING_ACCEPT}
              className="hidden"
              onChange={(e) => {
                pickBranding("logo", e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <input
              ref={bannerInputRef}
              type="file"
              accept={BRANDING_ACCEPT}
              className="hidden"
              onChange={(e) => {
                pickBranding("banner", e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            <div className="space-y-1.5">
              <Label htmlFor="st-logo">{tr("Logo")}</Label>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius)] border border-border bg-muted">
                  <BrandingPreview
                    key={logoUrl}
                    src={logoUrl}
                    show={!!logoUrl && !errors.logoUrl}
                    className="h-full w-full object-cover"
                    placeholder={
                      <ImageIcon className="h-5 w-5 text-muted-foreground" />
                    }
                  />
                </div>
                <div className="flex-1 space-y-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => logoInputRef.current?.click()}
                    disabled={upload.isPending}
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    {uploadingKind === "logo" ? tr("Uploading…") : tr("Upload logo")}
                  </Button>
                  <Input
                    id="st-logo"
                    type="url"
                    placeholder={tr("…or paste a URL: https://…/logo.png")}
                    maxLength={LOGO_URL_MAX}
                    aria-invalid={!!errors.logoUrl}
                    {...form.register("logoUrl")}
                  />
                </div>
              </div>
              {errors.logoUrl ? (
                <p className="text-sm text-destructive">
                  {tr(errors.logoUrl.message)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {tr("Square works best. Upload an image or paste a link; clear the field to remove it.")}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-banner">{tr("Banner")}</Label>
              <div className="overflow-hidden rounded-[var(--radius)] border border-border">
                <BrandingPreview
                  key={bannerUrl}
                  src={bannerUrl}
                  showResolution
                  show={!!bannerUrl && !errors.bannerUrl}
                  className="aspect-[4/1] w-full object-cover object-bottom"
                  placeholder={
                    <div className="flex aspect-[4/1] w-full items-center justify-center bg-gradient-to-r from-accent-soft to-muted">
                      <ImageIcon className="h-6 w-6 text-muted-foreground" />
                    </div>
                  }
                />
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={upload.isPending}
                >
                  <Upload className="mr-2 h-4 w-4" />
                  {uploadingKind === "banner" ? tr("Uploading…") : tr("Upload banner")}
                </Button>
                <Input
                  id="st-banner"
                  type="url"
                  placeholder={tr("…or paste a URL")}
                  maxLength={BANNER_URL_MAX}
                  aria-invalid={!!errors.bannerUrl}
                  {...form.register("bannerUrl")}
                />
              </div>
              {errors.bannerUrl ? (
                <p className="text-sm text-destructive">
                  {tr(errors.bannerUrl.message)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {tr("Use a sharp, wide photo around 2400 × 800 px (up to 5 MB). Keep the subject near the lower center. Clear the field to remove the cover.")}
                </p>
              )}
            </div>

            {uploadError ? (
              <p className="text-sm text-destructive">{tr(uploadError)}</p>
            ) : null}
            {upload.error ? (
              <p className="text-sm text-destructive">
                {getErrorMessage(upload.error, "Could not upload the image.")}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{tr("Rental conditions")}</CardTitle>
          <CardDescription>
            {tr("Shown on every car page and frozen into each booking's agreement when the customer requests it. Changing them never rewrites existing bookings.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="st-conditions">{tr("Conditions")}</Label>
            <Textarea
              id="st-conditions"
              className="min-h-40"
              placeholder={tr("Fuel policy, mileage limits, who may drive, cleaning fees, late-return charges…")}
              maxLength={CONDITIONS_MAX}
              aria-invalid={!!errors.rentalConditions}
              {...form.register("rentalConditions")}
            />
            {errors.rentalConditions ? (
              <p className="text-sm text-destructive">
                {tr(errors.rentalConditions.message)}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="st-min-age">{tr("Minimum driver age")}</Label>
              <Input
                id="st-min-age"
                inputMode="numeric"
                aria-invalid={!!errors.minDriverAge}
                {...form.register("minDriverAge")}
              />
              {errors.minDriverAge ? (
                <p className="text-sm text-destructive">
                  {tr(errors.minDriverAge.message)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {tr("Younger drivers cannot request your cars.")}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-default-deposit">{tr("Default security deposit")}</Label>
              <Input
                id="st-default-deposit"
                inputMode="decimal"
                placeholder={tr("No default")}
                aria-invalid={!!errors.defaultDeposit}
                {...form.register("defaultDeposit")}
              />
              {errors.defaultDeposit ? (
                <p className="text-sm text-destructive">
                  {tr(errors.defaultDeposit.message)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {tr("Applies to every car that does not set its own. Left empty, those cars ask for no deposit — and damage on them cannot be charged through Cibaura; you would settle it with the customer directly.")}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="st-deposit">{tr("Deposit note")}</Label>
            <Textarea
              id="st-deposit"
              placeholder={tr("e.g. A refundable $200 deposit is held on the customer's card at pickup.")}
              maxLength={DEPOSIT_NOTE_MAX}
              aria-invalid={!!errors.depositNote}
              {...form.register("depositNote")}
            />
            {errors.depositNote ? (
              <p className="text-sm text-destructive">
                {tr(errors.depositNote.message)}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {mutation.error ? (
        <p className="text-sm text-destructive" role="alert">
          {getErrorMessage(mutation.error, "Could not save your settings.")}
        </p>
      ) : null}
      {saved && !form.formState.isDirty ? (
        <p className="text-sm text-success" role="status">
          {tr("Settings saved.")}
        </p>
      ) : null}

      <Button
        type="submit"
        disabled={mutation.isPending || !form.formState.isDirty}
      >
        {mutation.isPending ? tr("Saving…") : tr("Save settings")}
      </Button>
    </form>
  );
}

// ── Payout bank details ───────────────────────────────────────────────────────

/** Mirrors the backend `PayoutBankDetailsDto` (`currency` is always USD). */
const PAYOUT_CURRENCY = "USD";
const ACCOUNT_NUMBER_REGEX = /^[0-9A-Za-z-]{6,60}$/;

const bankSchema = z.object({
  bankName: z
    .string()
    .trim()
    .min(2, "Enter the bank name")
    .max(120, "At most 120 characters"),
  accountHolder: z
    .string()
    .trim()
    .min(2, "Enter the account holder")
    .max(160, "At most 160 characters"),
  accountNumber: z
    .string()
    .trim()
    .regex(ACCOUNT_NUMBER_REGEX, "6–60 letters, digits or dashes"),
  accountType: z.enum(["checking", "savings"]),
});
type BankFormValues = z.infer<typeof bankSchema>;

function bankDefaults(settings: AgencySettings): BankFormValues {
  const bank = settings.payoutBankDetails;
  return {
    bankName: bank?.bankName ?? "",
    accountHolder: bank?.accountHolder ?? "",
    accountNumber: bank?.accountNumber ?? "",
    accountType: bank?.accountType ?? "checking",
  };
}

/**
 * The bank account payouts are wired to. Separate form so the profile can be
 * saved without touching money settings; "Remove" sends `null` after a
 * confirmation (no bank account = no payout requests until re-added).
 */
export function PayoutBankDetailsForm({
  settings,
}: {
  settings: AgencySettings;
}) {
  const tr = useTranslate();
  const [saved, setSaved] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const form = useForm<BankFormValues>({
    resolver: zodResolver(bankSchema),
    defaultValues: bankDefaults(settings),
  });
  const mutation = useSaveSettings(() => setSaved(true));
  const remove = useSaveSettings(() => setSaved(false));
  const errors = form.formState.errors;
  const hasBank = settings.payoutBankDetails !== null;

  function submit(values: BankFormValues) {
    setSaved(false);
    mutation.mutate(
      { payoutBankDetails: { ...values, currency: PAYOUT_CURRENCY } },
      { onSuccess: (next) => form.reset(bankDefaults(next)) },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Landmark className="h-4 w-4 text-primary" />
          {tr("Payout bank account")}
        </CardTitle>
        <CardDescription>
          {tr("Where we send your earnings when a payout request is paid. Only staff with the settings permission can see this.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bk-bank">{tr("Bank name")}</Label>
              <Input
                id="bk-bank"
                maxLength={120}
                placeholder="Banco Popular"
                aria-invalid={!!errors.bankName}
                {...form.register("bankName")}
              />
              {errors.bankName ? (
                <p className="text-sm text-destructive">
                  {tr(errors.bankName.message)}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bk-holder">{tr("Account holder")}</Label>
              <Input
                id="bk-holder"
                maxLength={160}
                placeholder={tr("Legal name on the account")}
                aria-invalid={!!errors.accountHolder}
                {...form.register("accountHolder")}
              />
              {errors.accountHolder ? (
                <p className="text-sm text-destructive">
                  {tr(errors.accountHolder.message)}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bk-number">{tr("Account number")}</Label>
              <Input
                id="bk-number"
                maxLength={60}
                autoComplete="off"
                aria-invalid={!!errors.accountNumber}
                {...form.register("accountNumber")}
              />
              {errors.accountNumber ? (
                <p className="text-sm text-destructive">
                  {tr(errors.accountNumber.message)}
                </p>
              ) : null}
            </div>
            <div className="grid grid-cols-[1fr_96px] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bk-type">{tr("Account type")}</Label>
                <Select id="bk-type" {...form.register("accountType")}>
                  <option value="checking">{tr("Checking")}</option>
                  <option value="savings">{tr("Savings")}</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bk-currency">{tr("Currency")}</Label>
                <Input id="bk-currency" value={PAYOUT_CURRENCY} disabled readOnly />
              </div>
            </div>
          </div>

          {mutation.error ? (
            <p className="text-sm text-destructive" role="alert">
              {getErrorMessage(mutation.error, "Could not save the bank account.")}
            </p>
          ) : null}
          {remove.error ? (
            <p className="text-sm text-destructive" role="alert">
              {getErrorMessage(remove.error, "Could not remove the bank account.")}
            </p>
          ) : null}
          {saved && !form.formState.isDirty ? (
            <p className="text-sm text-success" role="status">
              {tr("Bank account saved.")}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={
                mutation.isPending || remove.isPending || !form.formState.isDirty
              }
            >
              {mutation.isPending
                ? tr("Saving…")
                : hasBank
                  ? tr("Update bank account")
                  : tr("Save bank account")}
            </Button>
            {hasBank ? (
              <Button
                type="button"
                variant="outline"
                disabled={mutation.isPending || remove.isPending}
                onClick={() => setConfirmRemove(true)}
              >
                {tr("Remove")}
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>

      <Dialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={tr("Remove bank account?")}
        description={tr("You will not be able to request payouts until a bank account is added again. Pending payout requests are not affected.")}
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmRemove(false)}>
            {tr("Keep it")}
          </Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(
                { payoutBankDetails: null },
                {
                  onSuccess: (next) => {
                    form.reset(bankDefaults(next));
                    setConfirmRemove(false);
                  },
                },
              )
            }
          >
            {remove.isPending ? tr("Removing…") : tr("Remove bank account")}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
