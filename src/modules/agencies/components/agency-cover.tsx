"use client";

import { useState } from "react";
import Image from "next/image";
import { Building2 } from "lucide-react";
import { isOptimizableImage } from "@/shared/config/media";
import { cn } from "@/lib/utils";

/** Keep the foreground visible when a landscape photo fills a wider cover. */
export function AgencyCover({
  src,
  variant,
}: {
  src?: string | null;
  variant: "profile" | "card";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasPhoto = src && src !== failedSrc;
  const profile = variant === "profile";

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative w-full shrink-0 overflow-hidden bg-gradient-to-tr from-navy via-primary to-sky-500",
        !profile
          ? "aspect-[2.55]"
          : hasPhoto
            ? "aspect-[4/1] min-h-[clamp(8rem,4rem+22vw,14rem)]"
            : "h-24 sm:h-32",
      )}
    >
      {hasPhoto ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={profile ? "(min-width: 1024px) 85vw, 100vw" : "(max-width: 760px) 94vw, 30vw"}
          unoptimized={!isOptimizableImage(src)}
          priority={profile}
          onError={() => setFailedSrc(src)}
          className={cn(
            "object-cover object-bottom",
            !profile && "transition-transform motion-safe:group-hover:scale-105",
          )}
        />
      ) : (
        <Building2 className="absolute right-8 -bottom-4 size-28 text-white/15" />
      )}
    </div>
  );
}
