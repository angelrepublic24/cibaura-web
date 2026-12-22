"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLogin } from "@/modules/auth/hooks/auth.hook";
import { loginSchema } from "@/modules/auth/schema/auth.schema";
import type { LoginFormValues } from "@/modules/auth/types/auth.types";
import { roleHome, safeInternalPath } from "@/modules/auth/helpers/auth.helper";
import { useAuthStore } from "@/shared/auth/store";
import {
  API_ERROR_CODES,
  getErrorMessage,
  isApiErrorCode,
} from "@/shared/api/errors";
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

export function LoginForm({ next, passwordChanged = false }: { next?: string; passwordChanged?: boolean }) {
  const tr = useTranslate();
  const router = useRouter();
  const signIn = useAuthStore((s) => s.signIn);
  const mutation = useLogin();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const errorMessage = mutation.isError
    ? isApiErrorCode(mutation.error, API_ERROR_CODES.USER_SUSPENDED)
      ? tr("This account has been suspended. Contact support if you believe this is a mistake.")
      : getErrorMessage(mutation.error, "Could not log in. Please try again.")
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr("Welcome back")}</CardTitle>
        <CardDescription>{tr("Log in to manage your bookings.")}</CardDescription>
      </CardHeader>
      <CardContent>
        {passwordChanged ? <p role="status" className="mb-4 text-sm text-success">{tr("Your password was changed. Log in with your new password.")}</p> : null}
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit((values) =>
            mutation.mutate(values, {
              onSuccess: ({ user }) => {
                // The response set the httpOnly session cookies; only the
                // user snapshot is kept client-side.
                signIn(user);
                // An explicit ?next wins; otherwise land people in THEIR
                // ecosystem — agency owners/staff go straight to the agency
                // workspace, admins to the admin console, everyone else to
                // their customer account.
                //
                // KEPT for a PENDING applicant on purpose: `/agency` is no
                // longer "the dashboard", it is whichever of the three states
                // the account is in, so an applicant lands exactly on their
                // application status — which is what they log in to check. A
                // rejected owner lands on the verdict + its reason, which now
                // carries its own way back to the storefront. Branching on
                // verification status here is the alternative, and it is
                // worse: the login response carries roles only, so it would
                // mean hanging an agency read (and its failure modes) off the
                // auth path to choose between two screens that both explain
                // themselves.
                router.push(safeInternalPath(next, roleHome(user)));
              },
            }),
          )}
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="login-email">{tr("Email")}</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              aria-invalid={!!form.formState.errors.email}
              aria-describedby={
                form.formState.errors.email ? "login-email-error" : undefined
              }
              {...form.register("email")}
            />
            {form.formState.errors.email ? (
              <p id="login-email-error" className="text-sm text-red-600" role="alert">
                {form.formState.errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">{tr("Password")}</Label>
              <Link
                href="/auth/forgot-password"
                className="text-xs text-primary underline-offset-2 hover:underline"
              >
                {tr("Forgot password?")}
              </Link>
            </div>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!form.formState.errors.password}
              aria-describedby={
                form.formState.errors.password
                  ? "login-password-error"
                  : undefined
              }
              {...form.register("password")}
            />
            {form.formState.errors.password ? (
              <p id="login-password-error" className="text-sm text-red-600" role="alert">
                {form.formState.errors.password.message}
              </p>
            ) : null}
          </div>

          {errorMessage ? (
            <p className="text-sm text-red-600" role="alert">
              {tr(errorMessage)}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? tr("Logging in…") : tr("Log in")}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          {tr("No account yet?")}{" "}
          <Link
            href={
              next
                ? `/auth/register?next=${encodeURIComponent(next)}`
                : "/auth/register"
            }
            className="text-primary underline"
          >
            {tr("Create one")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
