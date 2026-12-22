"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight, IdCard, LockKeyhole } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { authKeys, useMe, useUpdateMe } from "@/modules/auth/hooks/auth.hook";
import { PHONE_MESSAGE, PHONE_REGEX, residenceCityField } from "@/modules/auth/schema/auth.schema";
import { useResidenceCountries } from "@/modules/catalog/hooks/catalog.hook";
import { verificationKeys } from "@/modules/verification/hooks/verification.hook";
import { dateOfBirthField } from "@/modules/verification/schema/verification.schema";
import { maxDateOfBirthIso } from "@/modules/verification/helpers/verification.helper";
import { useAuthStore } from "@/shared/auth/store";
import { getErrorMessage } from "@/shared/api/errors";
import { accountInitials } from "@/shared/helpers/account-navigation";
import { Button } from "@/shared/components/ui/button";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { SettingsEditorRow, SettingsPageTitle } from "./settings-section";
import type { User } from "@/shared/types/domain";

const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name"),
  phone: z.string().regex(PHONE_REGEX, PHONE_MESSAGE).or(z.literal("")),
  dateOfBirth: dateOfBirthField.or(z.literal("")),
  residenceCountryCode: z.string(),
  residenceCity: residenceCityField,
});
type Values = z.infer<typeof profileSchema>;
const defaults = (user: User): Values => ({
  fullName: user.fullName,
  phone: user.phone ?? "",
  dateOfBirth: user.dateOfBirth ?? "",
  residenceCountryCode: user.residenceCountryCode ?? "",
  residenceCity: user.residenceCity ?? "",
});

export function ProfilePanel() {
  const tr = useTranslate();
  const profile = useMe();
  const user = profile.data;
  const setUser = useAuthStore((state) => state.setUser);
  const qc = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      dateOfBirth: "",
      residenceCountryCode: "",
      residenceCity: "",
    },
  });
  const seededFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user || (seededFor.current === user.id && form.formState.isDirty))
      return;
    form.reset(defaults(user));
    seededFor.current = user.id;
  }, [user, form]);
  const mutation = useUpdateMe();
  const countries = useResidenceCountries();
  const residenceCountryCode = form.watch("residenceCountryCode");

  if (profile.isError)
    return (
      <ErrorState
        title={tr("Could not load your profile")}
        message={getErrorMessage(profile.error, "Please try again.")}
        onRetry={() => profile.refetch()}
      />
    );
  if (!user) return <LoadingState label={tr("Loading your profile…")} />;
  const onFile = Boolean(user.dateOfBirth);
  function save(values: Values) {
    mutation.mutate(
      {
        fullName: values.fullName.trim(),
        phone: values.phone.trim() || null,
        residenceCountryCode: values.residenceCountryCode || null,
        residenceCity: values.residenceCountryCode ? values.residenceCity.trim() || null : null,
        ...(!onFile && values.dateOfBirth
          ? { dateOfBirth: values.dateOfBirth }
          : {}),
      },
      {
        onSuccess: (updated) => {
          setUser(updated);
          qc.setQueryData(authKeys.me(), updated);
          void qc.invalidateQueries({ queryKey: verificationKeys.all });
          form.reset(defaults(updated));
        },
      },
    );
  }
  const errors = form.formState.errors;
  return (
    <div className="w-full">
      <SettingsPageTitle
        title={tr("Personal profile")}
        description={tr("The essentials for your next rental.")}
      />
      <form onSubmit={form.handleSubmit(save)} noValidate>
        <section className="settings-profile-intro">
          <span className="settings-avatar" aria-hidden="true">
            {accountInitials(user.fullName, user.email)}
          </span>
          <div>
            <h3>{user.fullName}</h3>
            <p>{user.email}</p>
          </div>
        </section>
        <SettingsEditorRow
          number="01"
          title={tr("Personal details")}
          description={tr("Your identity and driver age.")}
        >
          <div className="settings-fields">
            <label className="settings-field" htmlFor="profile-name">
              {tr("Full name")}
              <input
                id="profile-name"
                autoComplete="name"
                aria-invalid={!!errors.fullName}
                {...form.register("fullName")}
              />
              <small>{tr("Match the name on your driver's license.")}</small>
              {errors.fullName && (
                <span className="text-destructive">
                  {tr(errors.fullName.message)}
                </span>
              )}
            </label>
            <label className="settings-field" htmlFor="profile-dob">
              {tr("Date of birth")}
              <input
                id="profile-dob"
                type="date"
                max={maxDateOfBirthIso()}
                autoComplete="bday"
                readOnly={onFile}
                aria-invalid={!!errors.dateOfBirth}
                {...form.register("dateOfBirth")}
              />
              <small>
                {onFile ? (
                  <>
                    {tr("On file.")}{" "}
                    <Link href="/support" className="underline">
                      {tr("Contact support")}
                    </Link>{" "}
                    {tr("to correct it.")}
                  </>
                ) : (
                  tr("Add your date of birth before submitting your license. Once saved, corrections require support.")
                )}
              </small>
              {errors.dateOfBirth && (
                <span className="text-destructive">
                  {tr(errors.dateOfBirth.message)}
                </span>
              )}
            </label>
          </div>
        </SettingsEditorRow>
        <SettingsEditorRow
          number="02"
          title={tr("Contact information")}
          description={tr("For your account and rental updates.")}
        >
          <div className="settings-fields">
            <label className="settings-field" htmlFor="profile-email">
              {tr("Email address")}
              <input
                id="profile-email"
                type="email"
                value={user.email}
                readOnly
              />
              <small>
                <Link href="/support" className="underline">
                  {tr("Contact support")}
                </Link>{" "}
                {tr("to update your login email.")}
              </small>
            </label>
            <label className="settings-field" htmlFor="profile-phone">
              {tr("Phone number")}
              <input
                id="profile-phone"
                type="tel"
                autoComplete="tel"
                aria-invalid={!!errors.phone}
                {...form.register("phone")}
              />
              <small>{tr("Include your country code.")}</small>
              {errors.phone && (
                <span className="text-destructive">{tr(errors.phone.message)}</span>
              )}
            </label>
          </div>
        </SettingsEditorRow>
        <SettingsEditorRow
          number="03"
          title={tr("Where you live")}
          description={tr("Optional. No street address needed.")}
        >
          <div className="settings-fields">
            <label className="settings-field" htmlFor="profile-country">
              {tr("Country of residence")}
              <select
                id="profile-country"
                {...form.register("residenceCountryCode", {
                  onChange: () =>
                    form.setValue("residenceCity", "", { shouldDirty: true }),
                })}
                disabled={countries.isPending || countries.isError}
              >
                <option value="">{tr("Not specified")}</option>
                {countries.data?.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </select>
              <small>{tr("Choose the country where you live, even if you rent somewhere else.")}</small>
              {countries.isError && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => countries.refetch()}
                >
                  {tr("Retry countries")}
                </Button>
              )}
            </label>
            <label className="settings-field" htmlFor="profile-city">
              {tr("City")}
              <input
                id="profile-city"
                autoComplete="address-level2"
                placeholder={tr("Your city or town")}
                maxLength={160}
                {...form.register("residenceCity")}
                disabled={!residenceCountryCode}
                aria-invalid={!!errors.residenceCity}
              />
              <small>{tr("Optional. Enter your city or town in the selected country.")}</small>
              {errors.residenceCity && (
                <span className="text-destructive">{tr(errors.residenceCity.message)}</span>
              )}
            </label>
          </div>
        </SettingsEditorRow>
        {mutation.isError && (
          <p className="mt-4 text-sm text-destructive" role="alert">
            {getErrorMessage(
              mutation.error,
              "Could not save your profile. Please try again.",
            )}
          </p>
        )}
        {mutation.isSuccess && !form.formState.isDirty && (
          <p className="mt-4 text-sm text-success" role="status">
            {tr("Profile saved.")}
          </p>
        )}
        <div className="settings-editor-actions">
          <p>
            <LockKeyhole aria-hidden="true" />
            {tr("Your personal details are private.")}
          </p>
          <div className="settings-action-buttons">
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => {
                form.reset(defaults(user));
                mutation.reset();
              }}
            >
              {tr("Discard")}
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? tr("Saving…") : tr("Save changes")}
            </Button>
          </div>
        </div>
      </form>
      <section className="settings-next-step">
        <IdCard aria-hidden="true" />
        <div>
          <h3>{tr("Ready to verify your license?")}</h3>
          <p>
            {tr("Your license number, expiration date and photos live together in Documents.")}
          </p>
        </div>
        <Link href="/account/settings/documents">
          {tr("Open documents")}{" "}<ArrowRight aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
