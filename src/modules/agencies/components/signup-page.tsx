import { Localized } from "@/shared/i18n/localized";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CarFront,
  CircleDollarSign,
  LayoutDashboard,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { buttonVariants } from "@/shared/components/ui/button";
import { AGENCY_SIGNUP_PATH, HOST_SIGNUP_PATH } from "@/shared/config/supply";
import { cn } from "@/lib/utils";

const paths = { host: HOST_SIGNUP_PATH, agency: AGENCY_SIGNUP_PATH };
type Kind = keyof typeof paths;

// pricing.service.ts adds commission to the renter's price. Verification
// gates listing, and the host wizard adds the first car only after approval.
const pricing = {
  icon: CircleDollarSign,
  title: "Keep your daily rate",
  body: "Cibaura adds its commission to the renter’s price. You keep the rate you set.",
};

const content = {
  agency: {
    title: "Grow your rental business",
    intro:
      "Reach travelers and manage your entire fleet, from the first request to the final return.",
    action: "Apply as an agency",
    application: "Register your agency",
    documents:
      "Have your business registration, tax ID and the owner’s ID ready.",
    benefits: [
      pricing,
      {
        icon: LayoutDashboard,
        title: "One fleet calendar",
        body: "See online requests and walk-in bookings together. Block dates when a car is in the shop.",
      },
      {
        icon: UsersRound,
        title: "Manage every branch",
        body: "Give each team member access to the branches they manage.",
      },
    ],
    steps: [
      [
        "Register your business",
        "Enter your agency details and first branch address.",
      ],
      [
        "Verify your agency",
        "Upload your business registration and owner ID, then sign the host agreement.",
      ],
      [
        "List your fleet",
        "After approval, add your cars, set daily rates and activate your listings.",
      ],
    ],
  },
  host: {
    title: "Rent out your own car",
    intro:
      "Earn from your car on the days you don’t use it. Choose when it’s available and which booking requests to accept.",
    action: "Apply as a host",
    application: "Become a private host",
    documents:
      "Have your ID and pickup address ready. You’ll add your car after approval.",
    benefits: [
      pricing,
      {
        icon: CalendarDays,
        title: "Choose your dates",
        body: "Block out time for your own plans and decide where renters can pick up your car.",
      },
      {
        icon: ShieldCheck,
        title: "Document each rental",
        body: "A signed agreement and photos at pickup and return help you keep a record of every trip.",
      },
    ],
    steps: [
      [
        "Introduce yourself",
        "Enter your contact details and the address where renters can pick up your car.",
      ],
      [
        "Verify your identity",
        "Upload both sides of your ID and sign the host agreement online.",
      ],
      [
        "List your first car",
        "After approval, add photos, your daily rate and the vehicle registration.",
      ],
    ],
  },
} as const;

function ProfilePicker({ kind }: { kind: Kind }) {
  return (
    <nav
      aria-label="Application type"
      className="inline-flex max-w-full rounded-full border border-border bg-surface p-1"
    >
      {(["host", "agency"] as const).map((option) => {
        const Icon = option === "host" ? CarFront : Building2;
        return (
          <Link
            key={option}
            href={paths[option]}
            aria-current={kind === option ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-medium sm:px-4",
              kind === option
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <Localized text={option === "host" ? "Private host" : "Rental agency"} />
          </Link>
        );
      })}
    </nav>
  );
}

function SignupPhoto({ kind }: { kind: Kind }) {
  return (
    <Image
      src={`/onboarding/${kind}.webp`}
      alt=""
      width={1536}
      height={1024}
      sizes="(min-width: 1440px) 620px, (min-width: 768px) 45vw, 100vw"
      priority
      className="aspect-[3/2] w-full rounded-[var(--radius-lg)] object-cover"
    />
  );
}

export function SignupLanding({ kind }: { kind: Kind }) {
  const copy = content[kind];
  const path = paths[kind];

  return (
    <div className="marketplace-shell max-w-6xl pt-6 md:pt-12 lg:pt-16">
      <section className="grid items-center gap-7 md:grid-cols-[0.9fr_1.1fr] lg:gap-14">
        <div>
          <ProfilePicker kind={kind} />
          <h1 className="mt-6 text-balance text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-foreground lg:text-5xl xl:text-6xl">
            <Localized text={copy.title} />
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-muted-foreground lg:text-lg">
            <Localized text={copy.intro} />
          </p>
          <Link
            href={`/auth/register?next=${path}`}
            className={buttonVariants({
              size: "lg",
              className: "mt-6 w-full gap-3 sm:w-auto",
            })}
          >
            <Localized text={copy.action} />
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <p className="mt-3 text-sm text-muted-foreground">
            <Localized text={"Already have an account?"} />{" "}
            <Link
              href={`/auth/login?next=${path}`}
              className="font-semibold text-primary hover:underline"
            >
              <Localized text={"Log in"} />
            </Link>
          </p>
        </div>
        <SignupPhoto kind={kind} />
      </section>

      <ul className="my-10 grid gap-6 rounded-[var(--radius-lg)] bg-navy p-6 text-navy-foreground md:my-14 md:grid-cols-3 md:gap-0 md:px-2 md:py-8 lg:px-4">
        {copy.benefits.map(({ icon: Icon, title, body }) => (
          <li
            key={title}
            className="md:border-l md:border-white/20 md:px-5 md:first:border-l-0 lg:px-8"
          >
            <Icon className="size-6 text-neon" aria-hidden />
            <h2 className="mt-3 text-lg font-semibold"><Localized text={title} /></h2>
            <p className="mt-1 text-sm leading-relaxed text-cream/85"><Localized text={body} /></p>
          </li>
        ))}
      </ul>

      <section>
        <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
          <Localized text={"How to get started"} />
        </h2>
        <ol className="mt-6 grid gap-6 md:grid-cols-3 md:gap-8">
          {copy.steps.map(([title, body], index) => (
            <li key={title} className="flex gap-3">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-primary"
              >
                {index + 1}
              </span>
              <div>
                <h3 className="pt-1 font-semibold"><Localized text={title} /></h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  <Localized text={body} />
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/** Existing members resume their file without choosing a second profile. */
export function SignupApplication({
  kind,
  isMember,
  children,
}: {
  kind: Kind;
  isMember: boolean;
  children: ReactNode;
}) {
  if (isMember) {
    return <div className="mx-auto max-w-3xl px-4 py-10">{children}</div>;
  }

  return (
    <div className="marketplace-shell grid max-w-6xl items-start gap-7 py-7 lg:grid-cols-[2fr_3fr] lg:gap-12 lg:py-12">
      <div className="lg:sticky lg:top-24">
        <ProfilePicker kind={kind} />
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">
          <Localized text={content[kind].application} />
        </h1>
        <p className="mt-2 text-muted-foreground"><Localized text={content[kind].documents} /></p>
        <div className="mt-6 hidden lg:block">
          <SignupPhoto kind={kind} />
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
