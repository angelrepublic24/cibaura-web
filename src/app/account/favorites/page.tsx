"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import Link from "next/link";
import { Heart } from "lucide-react";
import { useFavoriteAgencies } from "@/modules/favorites/hooks/favorites.hook";
import { AgencyPublicCard } from "@/modules/agencies/components/agency-public-card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { buttonVariants } from "@/shared/components/ui/button";

/** /account/favorites — the agencies this user has hearted. */
export default function FavoritesPage() {
  const tr = useTranslate();
  const query = useFavoriteAgencies();

  const favorites = query.data ?? [];

  return (
    <div>
      <div className="mb-5 flex items-center gap-2">
        <Heart className="h-5 w-5 fill-red-500 text-red-500" />
        <h1 className="text-xl font-semibold text-foreground">
          {tr("Favorite agencies")}
        </h1>
      </div>

      {query.isLoading ? (
        <LoadingState label={tr("Loading favorites…")} className="py-16" />
      ) : query.isError ? (
        <ErrorState
          title={tr("Could not load favorites")}
          message={(query.error as Error).message}
          onRetry={() => query.refetch()}
        />
      ) : favorites.length === 0 ? (
        <EmptyState
          title={tr("No favorites yet")}
          description={tr("Tap the heart on any agency to save it here for quick access.")}
          className="py-16"
          action={
            <Link href="/agencies" className={buttonVariants({ variant: "outline" })}>
              {tr("Browse agencies")}
            </Link>
          }
        />
      ) : (
        <div className="marketplace-card-grid auto-rows-fr">
          {favorites.map((a) => (
            <AgencyPublicCard key={a.id} agency={a} />
          ))}
        </div>
      )}
    </div>
  );
}
