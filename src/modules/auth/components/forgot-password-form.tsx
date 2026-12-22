"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { useForgotPassword } from "@/modules/auth/hooks/auth.hook";
import { forgotPasswordSchema } from "@/modules/auth/schema/auth.schema";
import type { ForgotPasswordFormValues } from "@/modules/auth/types/auth.types";
import { getErrorMessage } from "@/shared/api/errors";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";

/**
 * "Forgot password" — asks for the email and shows the SAME confirmation
 * whether or not an account exists (the backend answers 202 either way, so
 * the form cannot be used to enumerate accounts). Guest accounts created by
 * a walk-in receive the account-claim email through the same route.
 */
export function ForgotPasswordForm() {
  const tr = useTranslate();
  const mutation = useForgotPassword();

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  if (mutation.isSuccess) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MailCheck className="h-5 w-5 text-success" />
            {tr("Check your inbox")}
          </CardTitle>
          <CardDescription>
            {tr("If an account exists for")}{" "}
            <span className="font-medium text-foreground">
              {form.getValues("email")}
            </span>
            {tr(", we have sent a link to reset your password. The link is valid for 30 minutes and can be used once.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {tr("Nothing arrived? Check your spam folder, or request a new link.")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => mutation.reset()}
            >
              {tr("Send another link")}
            </Button>
            <Link
              href="/auth/login"
              className="inline-flex h-10 items-center px-3 text-sm text-primary underline-offset-2 hover:underline"
            >
              {tr("Back to log in")}
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr("Reset your password")}</CardTitle>
        <CardDescription>
          {tr("Enter the email you registered with and we will send you a reset link.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit((values) => mutation.mutate(values.email))}
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="forgot-email">{tr("Email")}</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              autoFocus
              aria-invalid={!!form.formState.errors.email}
              aria-describedby={
                form.formState.errors.email ? "forgot-email-error" : undefined
              }
              {...form.register("email")}
            />
            {form.formState.errors.email ? (
              <p id="forgot-email-error" className="text-sm text-red-600" role="alert">
                {form.formState.errors.email.message}
              </p>
            ) : null}
          </div>

          {mutation.isError ? (
            <p className="text-sm text-red-600" role="alert">
              {getErrorMessage(
                mutation.error,
                "We could not send the email right now. Please try again in a minute.",
              )}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? tr("Sending…") : tr("Send reset link")}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          {tr("Remembered it?")}{" "}
          <Link href="/auth/login" className="text-primary underline">
            {tr("Log in")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
