"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { CheckCircle2, ChevronRight, Star } from "lucide-react";
import { useTranslate } from "@/shared/i18n/use-translate";
import { Button } from "@/shared/components/ui/button";
import { Dialog } from "@/shared/components/ui/dialog";
import { Textarea } from "@/shared/components/ui/textarea";
import { agencyKeys } from "../hooks/agency.hook";
import { agencyService } from "../services/agency.service";
import type { RenterReputation } from "../types/agency.types";

function ReviewForm({ bookingId }: { bookingId: string }) {
  const tr = useTranslate();
  const client = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const submitting = useRef(false);
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: agencyKeys.renterProfile(bookingId) }),
      client.invalidateQueries({ queryKey: ["agency", "requests"] }),
    ]);
  };
  const save = useMutation({
    mutationFn: () =>
      agencyService.reviewRenter(bookingId, {
        rating,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      }),
    retry: false,
    onSuccess: refresh,
    onError: (error) => {
      if (isAxiosError(error) && error.response?.status === 409) void refresh();
      submitting.current = false;
    },
  });
  return (
    <form
      className="space-y-3 rounded-2xl border border-border p-3 sm:p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!rating || submitting.current) return;
        submitting.current = true;
        save.mutate();
      }}
    >
      <fieldset disabled={save.isPending}>
        <legend className="font-semibold">{tr("Rate this customer")}</legend>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {tr("Only describe this rental. Other agencies can read your review. Leave out personal details.")}
        </p>
        <div className="mt-2 flex">
          {[1, 2, 3, 4, 5].map((value) => (
            <label
              key={value}
              className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center"
            >
              <input
                className="peer sr-only"
                type="radio"
                name="renter-rating"
                aria-label={tr("{0} out of 5", value)}
                value={value}
                checked={rating === value}
                onChange={() => setRating(value)}
              />
              <Star
                aria-hidden
                className={`size-7 rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-primary ${value <= rating ? "fill-amber-400 text-amber-500" : "text-muted-foreground"}`}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <Textarea
        aria-label={tr("Comment (optional)")}
        placeholder={tr("Comment (optional)")}
        maxLength={500}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        disabled={save.isPending}
        className="text-base sm:text-sm"
      />
      {save.isError && (
        <p role="alert" className="text-sm text-red-700">
          {isAxiosError(save.error) && save.error.response?.status === 400
            ? tr("Remove contact information, links and document numbers from your review.")
            : tr("Could not save this review. Please try again.")}
        </p>
      )}
      <Button className="w-full" type="submit" disabled={!rating || save.isPending || save.isSuccess}>
        {tr("Submit review")}
      </Button>
    </form>
  );
}

/** Cards use the inbox summary, so scrolling a page never fetches a profile per row. */
export function RenterProfileButton({
  bookingId,
  name,
  summary,
}: {
  bookingId: string;
  name: string;
  summary?: RenterReputation;
}) {
  const tr = useTranslate();
  const [open, setOpen] = useState(false);
  const query = useInfiniteQuery({
    queryKey: agencyKeys.renterProfile(bookingId),
    enabled: !summary || open,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => agencyService.renterProfile(bookingId, pageParam),
    getNextPageParam: ({ reviews }) =>
      reviews.items.length && reviews.page * reviews.pageSize < reviews.total ? reviews.page + 1 : undefined,
    retry: false,
    gcTime: 0,
  });
  const profile = query.data?.pages[0];
  const stats = !open && summary ? summary : (profile ?? summary);
  if (isAxiosError(query.error) && [401, 403, 404].includes(query.error.response?.status ?? 0)) return null;
  if (!stats) {
    return query.isPending ? (
      <div aria-busy className="h-14 animate-pulse rounded-xl bg-muted" />
    ) : (
      <Button variant="outline" onClick={() => void query.refetch()}>
        {tr("Retry customer profile")}
      </Button>
    );
  }
  const rated = stats.reviewCount > 0 && stats.ratingAvg !== null;
  const count = stats.reviewCount === 1 ? tr("1 review") : tr("{0} reviews", stats.reviewCount);
  const completed =
    stats.completedRentals === 1
      ? tr("1 completed rental")
      : tr("{0} completed rentals", stats.completedRentals);
  const rating = (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-sm font-semibold text-foreground">
      <Star
        aria-hidden
        className={`size-4 shrink-0 ${rated ? "fill-amber-400 text-amber-500" : "text-muted-foreground"}`}
      />
      {rated ? (
        <>
          {stats.ratingAvg?.toFixed(1)} <span className="font-normal text-muted-foreground">({count})</span>
        </>
      ) : (
        tr("No reviews yet")
      )}
    </span>
  );
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex min-h-12 w-full cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-primary/10 bg-primary/5 px-3 py-2.5 text-left transition hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <span className={summary ? "sr-only" : "font-semibold [overflow-wrap:anywhere]"}>{name}</span>
          {rating}
          <span className="text-xs text-muted-foreground">{completed}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          {stats.reviewStatus === "available" ? tr("Rate customer") : tr("View profile")}
          <ChevronRight aria-hidden className="size-4" />
        </span>
      </button>
      {open &&
        createPortal(
          <Dialog
            open
            onClose={() => setOpen(false)}
            title={tr("Customer profile")}
            className="max-h-[90dvh] max-w-lg overflow-y-auto overscroll-contain p-4 sm:p-6"
          >
            <div className="space-y-4">
              <div className="space-y-1 rounded-2xl bg-primary/5 p-4">
                <h3 className="text-lg font-bold [overflow-wrap:anywhere]">{name}</h3>
                {rating}
                <p className="text-sm text-muted-foreground">{completed}</p>
              </div>
              {query.isPending && <div aria-busy className="h-16 animate-pulse rounded-xl bg-muted" />}
              {profile?.reviewStatus === "available" && <ReviewForm bookingId={bookingId} />}
              {profile?.reviewStatus === "submitted" && (
                <p role="status" className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 aria-hidden className="size-4 shrink-0" />
                  {tr("Your agency reviewed this rental.")}
                </p>
              )}
              {profile && <h3 className="font-semibold">{tr("Reviews from agencies")}</h3>}
              {profile?.reviewCount === 0 && (
                <p className="text-sm text-muted-foreground">
                  {tr("No agency has reviewed this customer yet.")}
                </p>
              )}
              <ul className="divide-y divide-border">
                {query.data?.pages
                  .flatMap((page) => page.reviews.items)
                  .map((review) => (
                    <li key={review.id} className="space-y-1.5 py-3 first:pt-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold">
                        <Star className="size-4 fill-amber-400 text-amber-500" aria-hidden />
                        {review.rating}/5
                        <time
                          className="ml-auto text-xs font-normal text-muted-foreground"
                          dateTime={review.createdAt}
                        >
                          {new Date(review.createdAt).toLocaleDateString(tr.language, {
                            month: "short",
                            year: "numeric",
                          })}
                        </time>
                      </div>
                      {review.comment && (
                        <p className="whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere]">
                          {review.comment}
                        </p>
                      )}
                    </li>
                  ))}
              </ul>
              {query.isError ? (
                <Button
                  variant="outline"
                  onClick={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
                >
                  {tr("Retry customer profile")}
                </Button>
              ) : (
                query.hasNextPage && (
                  <Button
                    disabled={query.isFetchingNextPage}
                    variant="outline"
                    className="w-full"
                    onClick={() => void query.fetchNextPage()}
                  >
                    {tr("More reviews")}
                  </Button>
                )
              )}
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}
