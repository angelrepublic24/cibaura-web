import { Localized } from "@/shared/i18n/localized";
import Image from "next/image";
import { HomeInventory } from "@/modules/cars/components/home-inventory";
import { Globe, Search, CalendarCheck, KeyRound } from "lucide-react";
import { HeroSearch } from "@/modules/cars/components/hero-search";
import { HostCtaBand } from "@/modules/agencies/components/host-cta-band";
import { pageMetadata, SITE_DESCRIPTION } from "@/shared/seo/metadata";
import { OrganizationJsonLd } from "@/shared/seo/structured-data";

export function generateMetadata() {
  return pageMetadata({
    title: "Car rental from local agencies and private hosts",
    description: SITE_DESCRIPTION,
    path: "/",
  });
}

export default function HomePage() {
  const steps = [
    {
      icon: Search,
      title: "Find your car",
      text: "Choose a destination and dates. Compare cars, prices and pickup locations.",
    },
    {
      icon: CalendarCheck,
      title: "Request a booking",
      text: "Review the rental terms and send your request to the agency or private host.",
    },
    {
      icon: KeyRound,
      title: "Pick up the keys",
      text: "Once confirmed, arrange pickup in the app and inspect the car together.",
    },
  ];
  return (
    <div className="bg-surface pb-4 pt-3">
      <OrganizationJsonLd />
      <section aria-label="Find a rental car">
        <div className="rental-hero relative isolate mx-auto h-[clamp(318px,calc(40vw_+_190px),390px)] w-[96%] max-w-[1740px] overflow-hidden rounded-[22px] bg-[#24689e] md:h-[clamp(360px,32vw,548px)] md:rounded-[26px]">
          <div className="absolute inset-x-0 bottom-4 -z-20 h-[min(64vw,78%)] [mask-image:linear-gradient(transparent,black_23%)] md:inset-0 md:h-full md:[mask-image:none]">
            <Image
              src="/marketplace/world.webp"
              fill
              priority
              unoptimized
              alt=""
              className="object-cover object-[96%_center] md:object-[73%_46%]"
            />
          </div>
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(165deg,#03183ccb,#071d4059_36%,transparent_61%)] md:bg-[linear-gradient(90deg,#031638bf,#0216385c_43%,transparent_70%)]" />
          <div className="rental-hero-copy mx-auto flex h-full w-[90%] max-w-[1260px] flex-col pt-6 text-white md:justify-center md:pt-0 md:pb-10">
            <p className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] md:mb-5 md:text-xs">
              <Globe className="size-4 text-neon" />
              <Localized text={"Car rentals"} />
            </p>
            <h1 className="text-[clamp(31px,8.2vw,45px)] leading-[1.01] font-bold tracking-[-0.052em] md:text-[clamp(40px,4.65vw,74px)]">
              <Localized text={"Your next trip"} />
              <br />
              <Localized text={"starts here"} /><span className="text-neon">.</span>
            </h1>
            <p className="mt-5 hidden max-w-[min(38vw,24rem)] text-balance md:block lg:text-lg">
              <Localized text={"Compare cars from agencies and private hosts at your destination."} />
            </p>
          </div>
        </div>
        <div className="marketplace-shell relative -mt-10 max-w-[1260px] md:-mt-12">
          <HeroSearch />
        </div>
      </section>
      <div className="marketplace-shell max-w-[1260px]">
        <HomeInventory />
        <section id="how-it-works" className="scroll-mt-24 py-12 md:py-16">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl"><Localized text={"How Cibaura works"} /></h2>
          <div className="mt-7 grid gap-7 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-4 md:flex-col">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sky-50 text-primary">
                  <Icon className="size-6" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold"><Localized text={title} /></h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground md:text-base">
                    <Localized text={text} />
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      <HostCtaBand />
    </div>
  );
}
