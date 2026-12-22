"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useLegalCurrent } from "@/modules/legal/hooks/legal.hook";
import { LEGAL } from "@/shared/config/legal";

/**
 * "Version YYYY-MM-DD" line for the legal pages — sourced from the backend
 * (`GET /legal/current`) so the page always states the version users are
 * actually asked to accept; falls back to the build-time constant while
 * loading or when the API is unreachable.
 */
export function LegalVersion() {
  const tr = useTranslate();
  const query = useLegalCurrent();
  const version = query.data?.termsVersion ?? LEGAL.termsVersionFallback;
  return (
    <p className="text-sm text-muted-foreground">
      {tr("Version")}{" "}{version}
      <span className="text-muted-foreground/70">{" "}{tr("· effective on that date")}</span>
    </p>
  );
}
