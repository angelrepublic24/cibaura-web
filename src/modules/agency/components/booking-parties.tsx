"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { FileSignature, Mail, Phone, User } from "lucide-react";
import type {
  BookingAgreement,
  BookingCustomerDto,
} from "@/shared/types/domain";
import { formatDateTime, formatIsoDate } from "@/shared/utils/dates";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

/**
 * Renter identity as the agency/admin sees it (`booking.customer`, emitted
 * only for that viewer). Phone and email are actionable links so a
 * salesperson can call about a pickup in one tap.
 */
export function CustomerCard({ customer }: { customer: BookingCustomerDto }) {
  const tr = useTranslate();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <User className="h-4 w-4 text-primary" />
          {tr("Customer")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="font-medium text-foreground">{customer.name}</p>
        <ul className="mt-2 space-y-1 text-sm">
          {customer.email ? (
            <li>
              <a
                href={`mailto:${customer.email}`}
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                {customer.email}
              </a>
            </li>
          ) : (
            <li className="text-muted-foreground">{tr("Email not shared")}</li>
          )}
          {customer.phone ? (
            <li>
              <a
                href={`tel:${customer.phone}`}
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                <Phone className="h-3.5 w-3.5" />
                {customer.phone}
              </a>
            </li>
          ) : (
            <li className="text-muted-foreground">{tr("No phone on file")}</li>
          )}
        </ul>
      </CardContent>
    </Card>
  );
}


/**
 * The frozen rental agreement (ADR-0007): what the renter accepted, when,
 * under which terms version, plus the license (masked) and plate as they
 * were that day. Null on the wire → an honest "no agreement" note (walk-ins
 * and bookings that predate the snapshot).
 */
export function AgreementCard({
  agreement,
}: {
  agreement: BookingAgreement | null;
}) {
  const tr = useTranslate();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileSignature className="h-4 w-4 text-primary" />
          {tr("Rental agreement")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!agreement ? (
          <p className="text-sm text-muted-foreground">
            {tr("No agreement snapshot for this booking (counter sales and older bookings have none).")}
          </p>
        ) : (
          <div className="space-y-4 text-sm">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Row label={tr("Terms version")} value={agreement.termsVersion} />
              <Row label={tr("Accepted")} value={formatDateTime(agreement.acceptedAt, tr.language)} />
              <Row label={tr("Renter")} value={agreement.renter.fullName} />
              {/* Licence + expiry are withheld together for an agency viewer
                  outside the ADR-0011 window (accepted | active | returned). */}
              {agreement.renter.licenseMasked ? (
                <>
                  <Row
                    label={tr("Driver's license")}
                    value={agreement.renter.licenseMasked}
                  />
                  <Row
                    label={tr("License expiry")}
                    value={
                      agreement.renter.licenseExpiry
                        ? formatIsoDate(agreement.renter.licenseExpiry, tr.language)
                        : tr("Not recorded")
                    }
                    muted={!agreement.renter.licenseExpiry}
                  />
                </>
              ) : (
                <Row
                  label={tr("Driver's license")}
                  value={tr("Shared from acceptance until the car is returned")}
                  muted
                />
              )}
              <Row label={tr("Plate")} value={agreement.car.plate ?? "—"} />
            </dl>
            <div>
              <p className="text-xs text-muted-foreground">
                {tr("Agency conditions at request time")}
              </p>
              {agreement.agencyConditions ? (
                <p className="mt-1 whitespace-pre-line rounded-[var(--radius-sm)] border border-border bg-muted/40 p-3 text-foreground">
                  {agreement.agencyConditions}
                </p>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  {tr("The agency had no written conditions when this was requested.")}
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** `muted` marks a value that is absent or withheld rather than real data. */
function Row({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={muted ? "text-muted-foreground" : "text-foreground"}>
        {value}
      </dd>
    </div>
  );
}
