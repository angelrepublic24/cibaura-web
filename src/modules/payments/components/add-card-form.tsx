"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect, useRef, useState } from "react";
import {
  CardElement,
  Elements,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import {
  getStripe,
  stripeTestMode,
} from "@/modules/payments/helpers/payments.helper";
import { useAddPaymentMethod } from "@/modules/payments/hooks/payments.hook";
import { Button } from "@/shared/components/ui/button";
import { getErrorMessage } from "@/shared/api/errors";

const stripePromise = getStripe();

/**
 * Add-card form backed by Stripe Elements. The PAN is entered inside Stripe's
 * iframe and tokenized in the browser (`stripe.createPaymentMethod`) — our code
 * only ever sees the resulting `pm_...` id, which we exchange for a saved card
 * (brand/last4/exp) on the backend. No card number ever reaches our servers.
 */
type AddCardFormProps = {
  onDone: () => void;
  onBusyChange?: (busy: boolean) => void;
};

function CardForm({ onDone, onBusyChange }: AddCardFormProps) {
  const tr = useTranslate();
  const stripe = useStripe();
  const elements = useElements();
  const [cardError, setCardError] = useState<string | null>(null);
  const [cardReady, setCardReady] = useState(false);
  const [tokenizing, setTokenizing] = useState(false);
  const submitting = useRef(false);

  // The hook refreshes the card list; closing the form is this caller's job.
  const save = useAddPaymentMethod();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current || !stripe || !elements || !cardReady) return;
    const card = elements.getElement(CardElement);
    if (!card) return;

    submitting.current = true;
    onBusyChange?.(true);
    setCardError(null);
    save.reset();
    setTokenizing(true);
    try {
      const { paymentMethod, error } = await stripe.createPaymentMethod({
        type: "card",
        card,
      });
      if (error || !paymentMethod) {
        setCardError(error?.message ?? "We couldn't read that card.");
        return;
      }
      await save.mutateAsync(paymentMethod.id);
      onDone();
    } catch (error) {
      setCardError(getErrorMessage(error, "Could not save this card. Please try again."));
    } finally {
      submitting.current = false;
      setTokenizing(false);
      onBusyChange?.(false);
    }
  }

  const busy = tokenizing || save.isPending;

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-[var(--radius)] border border-border bg-surface p-4 shadow-sm"
    >
      <div className="rounded-[var(--radius-sm)] border border-border bg-background px-3 py-3">
        <CardElement
          onReady={() => setCardReady(true)}
          options={{
            style: {
              base: {
                fontSize: "16px",
                color: "#14181f",
                "::placeholder": { color: "#9a938a" },
              },
              invalid: { color: "#dc2626" },
            },
          }}
        />
      </div>

      {cardError ? (
        <p className="text-sm text-destructive" role="alert">{tr(cardError)}</p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={!stripe || !elements || !cardReady || busy}>
          {busy ? tr("Saving…") : cardReady ? tr("Save card") : tr("Loading card field…")}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={busy}>
          {tr("Cancel")}
        </Button>
      </div>

      {stripeTestMode ? (
        <p className="text-xs text-muted-foreground">
          {tr("Test mode — use")}{" "}<span className="font-medium">4242 4242 4242 4242</span>{tr(", any future expiry, any CVC.")}
        </p>
      ) : null}
    </form>
  );
}

export function AddCardForm({ onDone, onBusyChange }: AddCardFormProps) {
  const tr = useTranslate();
  // `getStripe()` resolves the Stripe.js instance, or `null` when the script
  // cannot load (ad-blocker, CSP, offline) — in which case `useStripe()` would
  // stay null forever and the form would render a dead, empty box with a
  // permanently disabled "Save card" button and no explanation. Resolve the
  // promise ourselves so we can show an explicit loading / could-not-load state
  // instead of mounting <Elements> into a silent dead end.
  const [stripeStatus, setStripeStatus] = useState<
    "loading" | "ready" | "failed"
  >("loading");

  useEffect(() => {
    let active = true;
    stripePromise
      .then((stripe) => {
        if (active) setStripeStatus(stripe ? "ready" : "failed");
      })
      .catch(() => {
        if (active) setStripeStatus("failed");
      });
    return () => {
      active = false;
    };
  }, []);

  if (stripeStatus === "loading") {
    return (
      <div className="rounded-[var(--radius)] border border-border bg-surface p-4 shadow-sm">
        <p className="text-sm text-muted-foreground">{tr("Loading payment form…")}</p>
      </div>
    );
  }

  if (stripeStatus === "failed") {
    return (
      <div className="space-y-3 rounded-[var(--radius)] border border-border bg-surface p-4 shadow-sm">
        <p className="text-sm text-destructive" role="alert">
          {tr("The payment form could not load. Disable your ad-blocker or check your connection, then reload the page to add a card.")}
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" onClick={() => window.location.reload()}>
            {tr("Reload")}
          </Button>
          <Button type="button" variant="outline" onClick={onDone}>
            {tr("Cancel")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Elements stripe={stripePromise}>
      <CardForm onDone={onDone} onBusyChange={onBusyChange} />
    </Elements>
  );
}
