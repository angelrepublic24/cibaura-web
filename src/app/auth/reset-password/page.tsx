import { Localized } from "@/shared/i18n/localized";
import Link from "next/link";
import { ResetPasswordForm } from "@/modules/auth/components/reset-password-form";
import { Logo } from "@/shared/components/logo";
import { pageMetadata } from "@/shared/seo/metadata";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateMetadata() {
  return pageMetadata({ title: "Reset password", description: "Choose a new password for your Cibaura account.", path: "/auth/reset-password", noIndex: true });
}

/**
 * /auth/reset-password?token=… — landing page of the password-reset email
 * (and of the app deep link `cibaura://reset-password?token=…`). The token
 * is read server-side from the query string and handed to the form; every
 * invalid/expired/used outcome renders its own honest state.
 */
export default async function ResetPasswordPage({ searchParams }: Props) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : undefined;

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="mb-8 flex flex-col items-center text-center">
        <Link
          href="/"
          aria-label="Cibaura home"
          className="inline-flex rounded-[var(--radius-sm)]"
        >
          <Logo priority />
        </Link>
        <p className="mt-3 text-sm text-muted-foreground">
          <Localized text={"Reservations and rentals, all in one place."} />
        </p>
      </div>
      <ResetPasswordForm token={token} />
    </div>
  );
}
