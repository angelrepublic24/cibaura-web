/** Compare exactly what the renter saw. Amounts and deadlines come from the API. */
type Quote = {
  currency: string;
  refundCents: number;
  retainedCents: number;
  tier: string;
  freeUntil: string | null;
};

export function sameCancellationQuote(shown: Quote, current: Quote): boolean {
  return (
    shown.currency === current.currency &&
    shown.refundCents === current.refundCents &&
    shown.retainedCents === current.retainedCents &&
    shown.tier === current.tier &&
    shown.freeUntil === current.freeUntil
  );
}
