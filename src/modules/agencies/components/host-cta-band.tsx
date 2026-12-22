import { Localized } from "@/shared/i18n/localized";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { AGENCY_SIGNUP_PATH, HOST_SIGNUP_LABEL, HOST_SIGNUP_PATH } from "@/shared/config/supply";

export function HostCtaBand() {
  return (
    <section className="marketplace-shell max-w-[1260px]">
      <div className="grid overflow-hidden rounded-3xl bg-navy text-white md:grid-cols-[1.08fr_1fr]">
        <div className="flex flex-col justify-center p-6 lg:p-12">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl"><Localized text={"Have a car to rent out?"} /></h2>
          <p className="mt-3 text-cream/85"><Localized text={"List your own car or bring your entire fleet."} /></p>
          <div className="mt-7 flex flex-wrap gap-3 text-sm font-semibold">
            <Link
              href={HOST_SIGNUP_PATH}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-neon px-4 text-navy"
            >
              <Localized text={HOST_SIGNUP_LABEL} /> <ArrowRight size={17} />
            </Link>
            <Link
              href={AGENCY_SIGNUP_PATH}
              className="inline-flex min-h-12 items-center rounded-xl border border-white/60 px-4 hover:bg-white/10"
            >
              <Localized text={"Register an agency"} />
            </Link>
          </div>
        </div>
        <div className="relative order-first min-h-48 md:order-last md:min-h-72">
          <Image
            src="/onboarding/host.webp"
            alt=""
            fill
            unoptimized
            className="object-cover object-[50%_28%]"
          />
        </div>
      </div>
    </section>
  );
}
