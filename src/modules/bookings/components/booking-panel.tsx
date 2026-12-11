"use client";

import { PriceBreakdown } from "@/shared/components/price-breakdown";
import {
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  useBookingQuote,
  useRequestBooking,
} from "@/modules/bookings/hooks/bookings.hook";
import type {
  QuoteInput,
  SignatureInput,
} from "@/modules/bookings/types/bookings.types";
import {
  RentalAgreementSignDialog,
  type SignStepError,
} from "@/modules/bookings/components/rental-agreement-sign-dialog";
import { useRequestPayment } from "@/modules/bookings/hooks/request-payment.hook";
import { useCheckoutConsent } from "@/modules/bookings/hooks/checkout-consent.hook";
import {
  BookingOutcomeUnknownError,
  unexpired,
} from "@/modules/bookings/helpers/checkout-consent";
import { useLegalCurrent } from "@/modules/legal/hooks/legal.hook";
import { CancellationPolicySummary } from "@/modules/legal/components/cancellation-policy";
import { TermsCheckbox } from "@/modules/auth/components/terms-checkbox";
import { useMyPaymentMethods } from "@/modules/payments/hooks/payments.hook";
import { useMyVerification } from "@/modules/verification/hooks/verification.hook";
import {
  AddressAutocomplete,
  type PickedAddress,
} from "@/shared/components/address-autocomplete";
import {
  DateRangePicker,
  addDaysIso,
  blockedDayPredicate,
} from "@/shared/components/date-range-picker";
import { useMyBlocks } from "@/modules/moderation/hooks/moderation.hook";
import { useAuthStore } from "@/shared/auth/store";
import {
  API_ERROR_CODES,
  getApiErrorCode,
  getErrorMessage,
  isApiErrorCode,
} from "@/shared/api/errors";
import type {
  CarDetail as CarDetailShape,
  PaymentMethod,
  Period,
  PickupType,
} from "@/shared/types/domain";
import { formatMoneyCents } from "@/shared/utils/money";
import {
  formatIsoDate,
  isoDateParts,
} from "@/shared/utils/dates";
import {
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";
import { cn } from "@/lib/utils";

/** Whole years between a YYYY-MM-DD birth date and a YYYY-MM-DD reference day. */
function ageOn(dateOfBirth: string, day: string): number {
  const birth = isoDateParts(dateOfBirth);
  const on = isoDateParts(day);
  let age = on.year - birth.year;
  if (
    on.month < birth.month ||
    (on.month === birth.month && on.day < birth.day)
  ) {
    age -= 1;
  }
  return age;
}

/**
 * Map the request-to-book gate errors (stable backend `code`s) to copy the
 * customer can act on. Anything unmapped falls back to the server message.
 */
function describeRequestError(
  error: unknown,
  /**
   * Whether THIS VIEWER is the one who blocked the agency. Read from their own
   * block list, so it reveals nothing about the other party: when it is false
   * the message stays neutral and the renter cannot tell "they blocked me"
   * from any other reason the car is unavailable.
   */
  viewerBlockedAgency = false,
): {
  message: string;
  action?: { label: string; href: string };
} {
  const code = getApiErrorCode(error);
  switch (code) {
    case API_ERROR_CODES.MODERATION_BLOCKED:
      /*
       * A BLOCK IS PRIVATE. The backend refuses the booking when EITHER side
       * blocked the other and deliberately does not say which — so neither
       * branch here names the other party or implies they did anything.
       * The blocker gets the one useful fact (it is their own block, and
       * where to undo it); everybody else gets "not available", full stop.
       */
      /*
       * Both strings OPEN WITH THE SAME SENTENCE on purpose. The blocker's
       * extra clause depends on a list fetched only once this error happens,
       * so the copy starts neutral and GAINS the clause a moment later —
       * never replaces one claim with a different one.
       */
      return viewerBlockedAgency
        ? {
            message:
              "This car cannot be booked because you blocked this agency. Unblock them if you want to rent from them again.",
            action: {
              label: "Blocked list",
              href: "/account/settings/blocked",
            },
          }
        : {
            message: "This car cannot be booked.",
          };
    case API_ERROR_CODES.TERMS_OUTDATED:
      return {
        message:
          "Our terms were updated while you were on this page. Please review and accept the current version, then request again.",
      };
    case API_ERROR_CODES.TERMS_ACCEPTANCE_REQUIRED:
      return {
        message:
          "You need to accept the Terms of Service to request a booking.",
      };
    case API_ERROR_CODES.CUSTOMER_NOT_VERIFIED:
      return {
        message:
          "Your identity is not verified yet. Complete the one-time verification to book.",
        action: {
          label: "Verify identity",
          href: "/account/settings/documents",
        },
      };
    case API_ERROR_CODES.VERIFICATION_INCOMPLETE:
      return {
        message:
          "Your verification is missing your date of birth, which agencies need to check their minimum driver age.",
        action: {
          label: "Add date of birth",
          href: "/account/settings/documents",
        },
      };
    case API_ERROR_CODES.DRIVER_TOO_YOUNG:
      return {
        message:
          "You do not meet this agency's minimum driver age on the pickup date, so this car cannot be requested.",
      };
    case API_ERROR_CODES.LICENSE_EXPIRES_BEFORE_END:
      return {
        message:
          "Your driver's license expires before this rental ends. Renew it or choose an earlier return date.",
        action: {
          label: "Update license",
          href: "/account/settings/documents",
        },
      };
    case API_ERROR_CODES.RENTAL_TOO_LONG:
      return {
        message:
          "This rental is longer than the maximum allowed. Choose a shorter period.",
      };
    case API_ERROR_CODES.SIGNATURE_REQUIRED:
      return {
        message:
          "Type your full name and tick the box to sign the rental agreement before sending the request.",
      };
    case API_ERROR_CODES.TEMPLATE_NOT_PUBLISHED:
      return {
        message:
          "The rental agreement is not available right now, so new requests are paused. Please try again later.",
      };
    default:
      return {
        message: getErrorMessage(
          error,
          "The request could not be sent. Please try again.",
        ),
      };
  }
}

/**
 * Booking panel: date range (blocked days disabled) + pickup choice
 * (branch | delivery-with-zone | delivery-to-address) + SERVER-computed
 * quote (POST /bookings/quote) + saved-card choice (the selected id travels
 * as `paymentMethodId`; the hold is placed on exactly that card, defaulting
 * to the backend's default = most recently saved) + terms acceptance
 * (`acceptTerms` + `termsVersion` from `GET /legal/current`) + the
 * "Review and sign the rental agreement" step (ADR-0010): the request is
 * only sent from the sign dialog, with the click-to-sign `signature`.
 * The client never multiplies days x rate — it renders the returned Pricing
 * verbatim, and only its `renter*` half: the platform commission is already
 * inside the quoted daily rate and is never itemised for a renter.
 *
 * Delivery zones come embedded in `CarDetail` — no extra request.
 */
export function BookingPanel({
  car,
  initialFrom,
  initialTo,
  occupied,
  availabilityWindow,
}: {
  car: CarDetailShape;
  initialFrom?: string;
  initialTo?: string;
  occupied: Period[];
  availabilityWindow: Period;
}) {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const legal = useLegalCurrent();

  // A card is required to book (the request places a hold on it). Gate the
  // request button on the customer having a saved payment method.
  const cardsQuery = useMyPaymentMethods(status === "authenticated");
  const cards = cardsQuery.data ?? [];
  const hasCard = cards.length > 0;

  // Which saved card the hold goes on. The list arrives newest-first, and the
  // backend's no-id fallback is the most recently saved card — so defaulting
  // to `cards[0]` shows exactly what the server would charge. The chosen id
  // travels as `paymentMethodId` (server-validated: 404 foreign, 400 expired).
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const selectedCard =
    cards.find((c) => c.id === selectedCardId) ?? cards[0] ?? null;

  // Identity gate: only a VERIFIED customer with a valid license can rent.
  // The server enforces it (assertCanRent); we read `/verification/me` to show
  // the right CTA up front instead of letting the request 403.
  const verifQuery = useMyVerification(status === "authenticated");
  const verification = verifQuery.data?.verification;
  const isVerified = verification?.status === "verified";

  const [range, setRange] = useState({
    from: initialFrom ?? "",
    to: initialTo ?? "",
  });
  const from = range.from;
  const to = range.to;
  const [calendarOpen, setCalendarOpen] = useState(!initialFrom || !initialTo);
  const [pickup, setPickup] = useState<PickupType>("branch_pickup");
  const [zoneId, setZoneId] = useState<string>("");
  const [deliveryAddr, setDeliveryAddr] = useState<PickedAddress | null>(null);
  const [deliveryReference, setDeliveryReference] = useState("");
  const [termsError, setTermsError] = useState<string | null>(null);

  const isDayBlocked = useMemo(() => blockedDayPredicate(occupied), [occupied]);

  // Dates pre-filled from the URL may collide with a block the customer has
  // not seen yet — flag it (the server would reject the request anyway).
  const rangeBlocked = useMemo(() => {
    if (!from || !to || to <= from) return false;
    for (let d = from; d < to; d = addDaysIso(d, 1)) {
      if (isDayBlocked(d)) return true;
    }
    return false;
  }, [from, to, isDayBlocked]);

  const zones = car.deliveryZones;
  // Address-based delivery when the branch enables it; else legacy zones (if any).
  const addressDelivery = car.branch.deliveryEnabled;
  const deliveryAvailable = addressDelivery || zones.length > 0;

  const deliveryReady = addressDelivery ? !!deliveryAddr : !!zoneId;
  const datesReady = !!from && !!to && to > from;
  const quoteReady =
    datesReady &&
    !rangeBlocked &&
    (pickup === "branch_pickup" || deliveryReady);

  // Delivery params for the server (a geocoded address takes precedence).
  const deliveryParams =
    pickup === "delivery"
      ? addressDelivery && deliveryAddr
        ? {
            deliveryAddress: deliveryAddr.formattedAddress,
            deliveryLat: deliveryAddr.lat,
            deliveryLng: deliveryAddr.lng,
            deliveryCityName: deliveryAddr.city,
            deliveryReference: deliveryReference.trim() || undefined,
          }
        : { deliveryZoneId: zoneId }
      : {};

  // ONE body for the quote, the agreement preview and the request itself,
  // so the text the customer signs is rendered from exactly what is sent.
  const quoteInput: QuoteInput = {
    carId: car.id,
    start: from,
    end: to,
    pickupType: pickup,
    ...deliveryParams,
  };

  const quoteQuery = useBookingQuote(quoteInput, quoteReady);

  // The sign step: opened once the panel's own gates pass; the request is
  // sent from inside it with the signature.
  const consent = useCheckoutConsent(
    {
      input: quoteInput,
      userId: status === "authenticated" ? (user?.id ?? null) : null,
      card: selectedCard,
      legalVersion: legal.data?.termsVersion ?? null,
      materialIdentity: JSON.stringify([
        user?.fullName,
        verification?.status,
        verification?.dateOfBirth,
        verification?.licenseExpiry,
        car.agency.name,
        car.make.name,
        car.model.name,
        car.year,
        car.agency.rentalConditions,
        car.agency.depositNote,
        legal.data?.cancellationPolicy,
      ]),
    },
    quoteQuery.data,
    () => quoteQuery.refetch(),
  );
  const [submittedBooking, setSubmittedBooking] = useState<{
    userId: string;
    id: string;
  } | null>(null);
  const submittedBookingId =
    submittedBooking?.userId === user?.id
      ? (submittedBooking?.id ?? null)
      : null;

  // Payment outcome state machine: `authorized` → redirect; `requires_action`
  // → Stripe 3DS challenge + "Verifying…" poll; `failed` → honest error.
  const payment = useRequestPayment({
    onAuthorized: (bookingId) => router.push(`/account/bookings/${bookingId}`),
  });

  const requestMutation = useRequestBooking();
  const requestInFlight = useRef(false);

  function sendRequest(input: {
    signature: SignatureInput;
    agreementConsentToken: string;
    consentExpiresAt: string;
  }) {
    if (requestInFlight.current) return;
    const frozen = consent.snapshot;
    if (
      !frozen ||
      !consent.isCurrent(frozen) ||
      !unexpired(input.consentExpiresAt)
    ) {
      consent.invalidate(
        "Your quote or agreement changed or expired. Review a fresh quote and agreement before signing again.",
      );
      return;
    }
    requestInFlight.current = true;
    requestMutation.mutate(
      {
        ...frozen.input,
        quoteToken: frozen.quote.token,
        agreementConsentToken: input.agreementConsentToken,
        // Always send the card the customer sees selected — even the default —
        // so what's displayed is exactly what gets the hold.
        paymentMethodId: frozen.card.id,
        termsVersion: frozen.termsVersion,
        // The click-to-sign collected in the agreement step.
        signature: input.signature,
      },
      {
        onSuccess: (booking) => {
          consent.close();
          if (!consent.isOwner(frozen)) return;
          setSubmittedBooking({ userId: frozen.userId, id: booking.id });
          payment.start(booking);
        },
        onError: async (error) => {
          const code = getApiErrorCode(error);
          if (error instanceof BookingOutcomeUnknownError) {
            consent.markUncertain(frozen, error.bookingId);
            return;
          }
          if (
            [
              API_ERROR_CODES.TERMS_OUTDATED,
              API_ERROR_CODES.QUOTE_CONFIRMATION_REQUIRED,
              API_ERROR_CODES.AGREEMENT_CONFIRMATION_REQUIRED,
            ].some((value) => value === code)
          ) {
            // Ask for a fresh consent against the new version (the agreement
            // must be re-read too, so the sign step closes).
            consent.invalidate(
              "The quote, terms or agreement changed. Review the refreshed quote and accept again before sending a new request.",
            );
            await legal.refetch();
          }
        },
        onSettled: () => {
          requestInFlight.current = false;
        },
      },
    );
  }

  const paymentBusy =
    payment.phase.step === "challenge" || payment.phase.step === "verifying";

  const quote =
    consent.snapshot?.quote ??
    (consent.refreshing ? undefined : quoteQuery.data);

  // A verified customer whose license expires before the chosen return date is
  // blocked server-side (assertCanRent). Warn + disable proactively.
  // Carries the expiry date itself so the warning can render it without
  // re-deriving (and without asserting) that it is present.
  const licenseExpiryBeforeReturn: string | null =
    isVerified &&
    verification?.licenseExpiry &&
    to &&
    verification.licenseExpiry < to
      ? verification.licenseExpiry
      : null;

  // Agency minimum driver age, checked on the pickup day (server does the
  // same in the business timezone). No date of birth on file → the server
  // answers VERIFICATION_INCOMPLETE, so point there first.
  const dobMissing = isVerified && verification?.dateOfBirth === null;
  const tooYoung =
    isVerified &&
    !!verification?.dateOfBirth &&
    !!from &&
    ageOn(verification.dateOfBirth, from) < car.agency.minDriverAge;

  const legalReady = legal.isSuccess && !!legal.data;

  /*
   * Only ONE of the two parties can be told why, and only about their OWN
   * block — so the list is fetched lazily, the instant the refusal happens
   * and never before. A blocked booking is rare; making every visitor to
   * every car page pay a request for it would not be.
   */
  const bookingBlocked = isApiErrorCode(
    requestMutation.error,
    API_ERROR_CODES.MODERATION_BLOCKED,
  );
  const myBlocks = useMyBlocks(bookingBlocked);
  const viewerBlockedAgency =
    myBlocks.data?.agencies.some((a) => a.id === car.agency.id) ?? false;

  const requestError: SignStepError | null = requestMutation.isError
    ? describeRequestError(requestMutation.error, viewerBlockedAgency)
    : null;

  function openSignStep() {
    if (!consent.acceptedTerms) {
      setTermsError("Accept the Terms of Service to continue.");
      return;
    }
    setTermsError(null);
    payment.reset(); // clear a previous failed attempt, if any
    requestMutation.reset();
    consent.open();
  }

  return (
    <Card className="h-fit lg:sticky lg:top-24">
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-baseline gap-1.5">
          <span className="text-2xl font-bold">
            {formatMoneyCents(
              quote?.pricing.renterDailyRateCents ?? car.renterDailyRateCents,
            )}
          </span>
          <span className="text-sm font-normal text-muted-foreground">
            / day
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        {/* Dates: two summary fields that open the blocked-days picker. */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="bp-from">Pickup</Label>
            <button
              id="bp-from"
              type="button"
              aria-expanded={calendarOpen}
              onClick={() => setCalendarOpen((v) => !v)}
              className={cn(
                "flex h-10 w-full items-center rounded-[var(--radius-sm)] border border-border bg-surface px-3.5 text-left text-sm shadow-sm transition-colors hover:border-border-strong focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                !from && "text-muted-foreground",
              )}
            >
              {from ? formatIsoDate(from) : "Add date"}
            </button>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bp-to">Return</Label>
            <button
              id="bp-to"
              type="button"
              aria-expanded={calendarOpen}
              onClick={() => setCalendarOpen((v) => !v)}
              className={cn(
                "flex h-10 w-full items-center rounded-[var(--radius-sm)] border border-border bg-surface px-3.5 text-left text-sm shadow-sm transition-colors hover:border-border-strong focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                !to && "text-muted-foreground",
              )}
            >
              {to ? formatIsoDate(to) : "Add date"}
            </button>
          </div>
        </div>

        {calendarOpen ? (
          <DateRangePicker
            value={range}
            onChange={(next) => {
              setRange(next);
              if (next.from && next.to) setCalendarOpen(false);
            }}
            minDate={availabilityWindow.start}
            maxDate={availabilityWindow.end}
            isDayBlocked={isDayBlocked}
          />
        ) : null}

        {rangeBlocked ? (
          <p
            className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            role="alert"
          >
            The car is unavailable on some of these days. Pick different dates —
            blocked days are marked in the calendar.
          </p>
        ) : null}

        {/* Pickup choice: branch pickup or delivery to a zone */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Pickup option</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="pickup"
              checked={pickup === "branch_pickup"}
              onChange={() => setPickup("branch_pickup")}
            />
            Pick up at the branch (free)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="pickup"
              checked={pickup === "delivery"}
              disabled={!deliveryAvailable}
              onChange={() => setPickup("delivery")}
            />
            {addressDelivery
              ? "Deliver to my address (extra fee)"
              : "Delivery (airport / hotel zone — extra fee)"}
            {!deliveryAvailable ? (
              <span className="text-xs text-muted-foreground">
                (not offered)
              </span>
            ) : null}
          </label>
        </fieldset>

        {pickup === "delivery" ? (
          addressDelivery ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="bp-address">Delivery address</Label>
                <AddressAutocomplete
                  id="bp-address"
                  countryCode={car.location.countryCode}
                  onSelect={setDeliveryAddr}
                  onClear={() => setDeliveryAddr(null)}
                />
                <p className="text-xs text-muted-foreground">
                  Fee from{" "}
                  {formatMoneyCents(car.branch.renterDeliveryBaseFeeCents)} +{" "}
                  {formatMoneyCents(car.branch.renterDeliveryPerKmCents)}/km
                  {car.branch.deliveryMaxKm
                    ? ` · within ${car.branch.deliveryMaxKm} km`
                    : ""}
                  .
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bp-ref">Reference (optional)</Label>
                <Input
                  id="bp-ref"
                  placeholder="e.g. blue gate, ring twice"
                  value={deliveryReference}
                  maxLength={300}
                  onChange={(e) => setDeliveryReference(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="bp-zone">Delivery zone</Label>
              <Select
                id="bp-zone"
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
              >
                <option value="">Select a zone</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} (+{formatMoneyCents(z.renterFeeCents)})
                  </option>
                ))}
              </Select>
            </div>
          )
        ) : null}

        {/* Server-side quote — rendered verbatim, never computed here. */}
        {quoteReady ? (
          !consent.snapshot && (quoteQuery.isLoading || consent.refreshing) ? (
            <LoadingState label="Getting your quote…" className="py-4" />
          ) : !consent.snapshot && quoteQuery.isError ? (
            <ErrorState
              title="Quote unavailable"
              message={describeRequestError(quoteQuery.error).message}
              onRetry={() => quoteQuery.refetch()}
              className="py-4"
            />
          ) : quote ? (
            <div className="rounded-[var(--radius-sm)] border border-border bg-muted/60 p-4">
              <PriceBreakdown
                pricing={quote.pricing}
                viewer="renter"
                deposit={{
                  cents: quote.depositCents,
                  required: quote.depositRequired,
                }}
              />
              {quote.depositRequired ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  The security deposit is a separate hold at check-in, as stated
                  in the agreement.
                </p>
              ) : null}
            </div>
          ) : null
        ) : (
          <p className="text-sm text-muted-foreground">
            Choose dates
            {pickup === "delivery"
              ? addressDelivery
                ? " and a delivery address"
                : " and a zone"
              : ""}{" "}
            to see the total.
          </p>
        )}

        {/* Which saved card takes the hold — compact selector, defaulting to
            the backend's own default (the most recently saved card). */}
        {status === "authenticated" && isVerified && hasCard ? (
          <div className="space-y-1.5">
            <Label htmlFor="bp-card">Pay with</Label>
            <Select
              id="bp-card"
              value={selectedCard?.id ?? ""}
              onChange={(e) => setSelectedCardId(e.target.value)}
            >
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCardOption(c)}
                </option>
              ))}
            </Select>
            <p className="text-xs text-muted-foreground">
              The hold is placed on this card and only captured when the agency
              accepts.
              {car.depositRequired
                ? " The security deposit is held on the same card at check-in."
                : ""}
            </p>
          </div>
        ) : null}

        {/* Proactive gate warnings (the server blocks all of them too). */}
        {licenseExpiryBeforeReturn ? (
          <p className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Your driver&apos;s license expires on{" "}
              {formatIsoDate(licenseExpiryBeforeReturn)}, before this rental
              ends. Renew your license or choose an earlier return date.
            </span>
          </p>
        ) : null}
        {tooYoung ? (
          <p className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {car.agency.name} requires drivers to be at least{" "}
              {car.agency.minDriverAge} on the pickup date, so this car cannot
              be requested with your date of birth on file.
            </span>
          </p>
        ) : null}
        {dobMissing ? (
          <p className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Agencies check a minimum driver age.{" "}
              <Link
                href="/account/settings/documents"
                className="font-medium underline underline-offset-2"
              >
                Add your date of birth
              </Link>{" "}
              to your verification before requesting.
            </span>
          </p>
        ) : null}

        {status === "authenticated" && isVerified && hasCard ? (
          <TermsCheckbox
            id="bp-terms"
            inputProps={{
              checked: consent.acceptedTerms,
              onChange: (e) => {
                consent.setTermsChecked(e.target.checked);
                if (e.target.checked) setTermsError(null);
              },
            }}
            disabled={
              !legalReady || quoteQuery.isError ||
              consent.refreshing ||
              requestMutation.isPending ||
              Boolean(consent.uncertain) ||
              Boolean(submittedBookingId)
            }
            error={termsError ?? undefined}
            label={
              <>
                I agree to the{" "}
                <Link
                  href="/legal/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline underline-offset-2"
                >
                  Terms of Service
                </Link>
                , the cancellation policy and {car.agency.name}&apos;s rental
                conditions above.
              </>
            }
            hint={
              legal.isLoading ? (
                "Loading the current terms…"
              ) : legal.isError ? (
                <>
                  The current terms could not be loaded.{" "}
                  <button
                    type="button"
                    className="text-primary underline underline-offset-2"
                    onClick={() => legal.refetch()}
                  >
                    Try again
                  </button>
                </>
              ) : null
            }
          />
        ) : null}

        {status !== "authenticated" ? (
          <Button
            className="w-full"
            variant="outline"
            onClick={() =>
              router.push(
                `/auth/login?next=${encodeURIComponent(
                  typeof window !== "undefined"
                    ? window.location.pathname + window.location.search
                    : "/",
                )}`,
              )
            }
          >
            Log in to request
          </Button>
        ) : verifQuery.isLoading || cardsQuery.isLoading ? (
          <Button className="w-full" disabled>
            Checking eligibility…
          </Button>
        ) : verifQuery.isError || cardsQuery.isError ? (
          <div className="space-y-2 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-3">
            <p className="text-xs text-red-700">
              We could not check your booking eligibility. Please try again.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (verifQuery.isError) void verifQuery.refetch();
                if (cardsQuery.isError) void cardsQuery.refetch();
              }}
            >
              Try again
            </Button>
          </div>
        ) : !isVerified ? (
          <Button
            className="w-full"
            variant="outline"
            onClick={() => router.push("/account/settings/documents")}
          >
            Verify your identity to book
          </Button>
        ) : !hasCard ? (
          <Button
            className="w-full"
            variant="outline"
            onClick={() => router.push("/account/settings/payment-methods")}
          >
            Add a payment method to book
          </Button>
        ) : (
          <Button
            className="w-full"
            disabled={
              !quoteReady ||
              quoteQuery.isFetching ||
              consent.refreshing ||
              quoteQuery.isError ||
              licenseExpiryBeforeReturn !== null ||
              tooYoung ||
              dobMissing ||
              !legalReady ||
              requestMutation.isPending ||
              paymentBusy ||
              Boolean(consent.uncertain) ||
              Boolean(submittedBookingId)
            }
            onClick={openSignStep}
          >
            {requestMutation.isPending
              ? "Sending request…"
              : payment.phase.step === "challenge"
                ? "Waiting for your bank…"
                : payment.phase.step === "verifying"
                  ? "Verifying your payment…"
                  : "Review agreement and request"}
          </Button>
        )}

        {consent.snapshot && (
          <RentalAgreementSignDialog
            key={consent.snapshot.quote.token}
            onClose={consent.close}
            snapshot={consent.snapshot}
            isCheckoutCurrent={() =>
              Boolean(consent.snapshot && consent.isCurrent(consent.snapshot))
            }
            onInvalidated={(message) => {
              consent.invalidate(message);
              void legal.refetch();
            }}
            agencyName={car.agency.name}
            carLabel={`${car.make.name} ${car.model.name} ${car.year}`}
            onSign={(signature, preview) => {
              sendRequest({
                signature,
                agreementConsentToken: preview.agreementConsentToken,
                consentExpiresAt: preview.consentExpiresAt,
              });
            }}
            signing={requestMutation.isPending}
            error={requestError}
          />
        )}

        {consent.notice && (
          <p role="alert" className="text-sm text-destructive">
            {consent.notice}
          </p>
        )}
        {consent.uncertain && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-border p-3 text-sm"
          >
            <p>
              We could not confirm the result of your request. Check your
              rentals and payment status before submitting another request.
            </p>
            <Link
              className="font-medium text-primary underline"
              href={
                consent.uncertain.bookingId
                  ? `/account/bookings/${consent.uncertain.bookingId}`
                  : "/account"
              }
            >
              {consent.uncertain.bookingId
                ? "Check this booking"
                : "Check my rentals"}
            </Link>
          </div>
        )}

        {/* 3DS in flight: the bank challenge is open in Stripe's window. */}
        {payment.phase.step === "challenge" ? (
          <p className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-border bg-muted/60 p-3 text-xs text-muted-foreground">
            <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
            Your bank asked for extra verification. Complete the challenge in
            the window that just opened — we&apos;ll take it from there.
          </p>
        ) : null}

        {/* Challenge passed; the payment is being confirmed server-side. */}
        {payment.phase.step === "verifying" ? (
          <p className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-border bg-muted/60 p-3 text-xs text-muted-foreground">
            <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
            Verifying your payment… this usually takes a few seconds. Please
            keep this page open.
          </p>
        ) : null}

        {/* Verification could not be confirmed; the current server status wins. */}
        {payment.phase.step === "failed" ? (
          <div className="space-y-2 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-3">
            <p className="text-xs text-red-700">{payment.phase.message}</p>
            {submittedBookingId ? (
              <Link
                className="text-sm font-medium text-primary underline"
                href={`/account/bookings/${submittedBookingId}`}
              >
                Check this booking before trying again
              </Link>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => payment.reset()}
              >
                Try again
              </Button>
            )}
          </div>
        ) : null}

        {status !== "authenticated" ? null : !isVerified &&
          !verifQuery.isLoading ? (
          <p className="text-xs text-muted-foreground">
            A one-time identity check is required before your first booking.
          </p>
        ) : null}

        {requestError && !consent.snapshot && !consent.uncertain ? (
          <div
            className="space-y-2 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 p-3"
            role="alert"
          >
            <p className="text-sm text-red-700">{requestError.message}</p>
            {requestError.action ? (
              <Link
                href={requestError.action.href}
                className="inline-flex text-sm font-medium text-red-800 underline underline-offset-2"
              >
                {requestError.action.label}
              </Link>
            ) : null}
          </div>
        ) : null}

        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />A
          temporary card hold is placed when you request. Your card is charged
          after the agency accepts and the free-cancellation period ends. The
          agency has 24 hours to answer, after which an unanswered request
          expires and the hold is released. You review and sign the rental
          agreement before the request is sent.
        </p>

        <CancellationPolicySummary variant="inline" className="text-xs" />
      </CardContent>
    </Card>
  );
}

/** "Visa •••• 4242 — expires 12/2027" for the card `<option>` rows. */
function formatCardOption(c: PaymentMethod): string {
  const brand = c.brand
    ? c.brand.charAt(0).toUpperCase() + c.brand.slice(1)
    : "Card";
  const month = String(c.expMonth).padStart(2, "0");
  return `${brand} •••• ${c.last4} — expires ${month}/${c.expYear}`;
}
