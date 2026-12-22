"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect } from "react";
import { captureException } from "@sentry/nextjs";

import { ErrorState } from "@/shared/components/states";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const tr = useTranslate();
  useEffect(() => {
    captureException(error);
  }, [error]);
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <ErrorState
        title={tr("Unexpected error")}
        message={tr("We couldn't load this page. Please try again. If the problem continues, come back in a few minutes.")}
        onRetry={reset}
      />
    </div>
  );
}
