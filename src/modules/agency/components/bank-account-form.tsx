"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { agencyService } from "../services/agency.service";
import { agencyKeys } from "../hooks/agency.hook";
import {
  bankDraftError,
  emptyBankDraft,
  type BankAccountDraft,
  type BankAccountSetup,
} from "../schema/bank-account.schema";
import { getApiErrorCode, getErrorMessage } from "@/shared/api/errors";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { ErrorState, LoadingState } from "@/shared/components/states";

export function BankAccountForm({ onClose }: { onClose: () => void }) {
  const setup = useQuery({
    queryKey: [...agencyKeys.payoutAccount(), "bank-setup"],
    queryFn: () => agencyService.bankAccountSetup(),
    refetchOnWindowFocus: false,
  });
  if (setup.isPending)
    return <LoadingState label="Loading bank account fields…" />;
  if (setup.isError)
    return (
      <div className="space-y-4">
        <ErrorState
          message={getErrorMessage(
            setup.error,
            "Could not load the bank form.",
          )}
          onRetry={() => void setup.refetch()}
        />
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    );
  return <BankFormReady spec={setup.data} onClose={onClose} />;
}

function BankFormReady({
  spec,
  onClose,
}: {
  spec: BankAccountSetup;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<BankAccountDraft>(() => ({
    ...emptyBankDraft(),
    identity: { ...emptyBankDraft().identity, ...spec.identityDefaults },
  }));
  const [confirmation, setConfirmation] = useState("");
  const [step, setStep] = useState<"details" | "verify">("details");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [proof, setProof] = useState<{
    challengeId: string;
    expiresAt: string;
    emailMasked: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: agencyKeys.payoutAccount() });
    void qc.invalidateQueries({ queryKey: agencyKeys.wallet() });
  };
  const identityField = (
    key: keyof BankAccountDraft["identity"],
    label: string,
    maxLength = 100,
  ) => (
    <div className="space-y-2" key={key}>
      <Label htmlFor={`bank-${key}`}>{label}</Label>
      <Input
        id={`bank-${key}`}
        value={draft.identity[key]}
        maxLength={maxLength}
        required
        autoComplete="off"
        type={key === "idNumber" ? "password" : "text"}
        disabled={busy}
        onChange={(event) =>
          setDraft((value) => ({
            ...value,
            identity: { ...value.identity, [key]: event.target.value },
          }))
        }
      />
    </div>
  );

  async function submit() {
    setError(null);
    const invalid = bankDraftError(spec, draft, confirmation);
    if (invalid) {
      setError(invalid);
      setStep("details");
      return;
    }
    if (step === "details") {
      setStep("verify");
      return;
    }
    setBusy(true);
    try {
      if (!proof) {
        const result = await agencyService.requestPayoutVerification(password);
        setProof(result);
      } else {
        // Sensitive variables stay in this mounted form and the HTTP request;
        // they never enter a TanStack mutation/query cache or persistent store.
        await agencyService.saveBankAccount({
          ...draft,
          challengeId: proof.challengeId,
          code,
        });
        setDraft(emptyBankDraft());
        setConfirmation("");
        setCode("");
        setProof(null);
        setSaved(true);
        refresh();
      }
    } catch (cause) {
      setError(
        getErrorMessage(
          cause,
          "We could not confirm the bank update. Refresh the account status before trying another change.",
        ),
      );
      if (proof && getApiErrorCode(cause) !== "PAYOUT_VERIFICATION_INVALID") {
        setDraft((value) => ({
          ...value,
          fields: {},
          identity: { ...value.identity, idNumber: "" },
        }));
        setConfirmation("");
        setProof(null);
        setStep("details");
        refresh();
      }
      setCode("");
    } finally {
      setPassword("");
      setBusy(false);
    }
  }

  if (saved)
    return (
      <div
        role="status"
        className="space-y-4 rounded-xl border border-border p-5"
      >
        <p className="font-semibold">Bank details submitted</p>
        <p className="text-sm text-muted-foreground">
          Your bank details were sent for verification. Withdrawals become
          available when the account status is Active.
        </p>
        <Button onClick={onClose}>Done</Button>
      </div>
    );

  return (
    <form
      className="w-full space-y-6 rounded-xl border border-border p-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div>
        <h3 className="text-lg font-semibold">
          {step === "details"
            ? "Add or change bank account"
            : "Verify bank account change"}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Dominican Republic · Paid in DOP. Enter your details here; no bank
          login or separate Stripe login is needed.
        </p>
      </div>
      {step === "details" ? (
        <>
          <fieldset className="grid gap-4 md:grid-cols-2" disabled={busy}>
            <legend className="mb-3 font-medium">Bank details</legend>
            {spec.fields
              .filter((field) => field.minLength > 0)
              .map((field) => (
                <div className="space-y-2" key={field.key}>
                  <Label htmlFor={`bank-${field.key}`}>{field.label}</Label>
                  <Input
                    id={`bank-${field.key}`}
                    value={draft.fields[field.key] ?? ""}
                    type={field.key === "account_number" ? "password" : "text"}
                    autoComplete="off"
                    minLength={field.minLength}
                    maxLength={field.maxLength}
                    pattern={field.pattern}
                    required
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      setDraft((value) => ({
                        ...value,
                        fields: {
                          ...value.fields,
                          [field.key]: event.target.value,
                        },
                      }))
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    {field.key === "routing_number"
                      ? "The Dominican bank code (1–3 digits), not a US routing number. Ask your bank if unsure."
                      : field.key === "branch_number"
                        ? "Use the branch code provided by your bank."
                        : "Use the bank account number, not a card number."}
                  </p>
                </div>
              ))}
            <div className="space-y-2">
              <Label htmlFor="bank-confirm">Confirm account number</Label>
              <Input
                id="bank-confirm"
                type="password"
                autoComplete="off"
                value={confirmation}
                maxLength={28}
                required
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bank-type">Account type</Label>
              <select
                id="bank-type"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={draft.accountType}
                onChange={(event) =>
                  setDraft((value) => ({
                    ...value,
                    accountType:
                      event.target.value === "checking"
                        ? "checking"
                        : "savings",
                  }))
                }
              >
                <option value="savings">Savings</option>
                <option value="checking">Checking</option>
              </select>
            </div>
          </fieldset>
          <fieldset className="grid gap-4 md:grid-cols-2" disabled={busy}>
            <legend className="mb-3 font-medium">Account holder</legend>
            {spec.entityType === "company" ? (
              identityField("legalName", "Business legal name", 200)
            ) : (
              <>
                {identityField("givenName", "Legal given names")}
                {identityField("surname", "Legal surnames")}
              </>
            )}
            {identityField("addressLine1", "Street address", 200)}
            {identityField("city", "City")}
            {spec.identityNumberOnFile ? (
              <p className="text-sm text-muted-foreground md:col-span-2">
                {spec.entityType === "company"
                  ? "Your saved RNC will be used automatically."
                  : "Your saved Dominican identity number will be used automatically."}
              </p>
            ) : (
              identityField(
                "idNumber",
                spec.entityType === "company"
                  ? "RNC"
                  : "Dominican identity number",
                40,
              )
            )}
          </fieldset>
        </>
      ) : (
        <div className="space-y-4">
          <p className="rounded-lg bg-muted p-3 text-sm">
            Bank account ending in{" "}
            <strong>{draft.fields.account_number?.slice(-4)}</strong> · DOP ·{" "}
            {draft.accountType === "checking" ? "Checking" : "Savings"}
          </p>
          {proof ? (
            <div className="space-y-2">
              <Label htmlFor="bank-code">Email verification code</Label>
              <p className="text-sm text-muted-foreground">
                Sent to {proof.emailMasked}. Expires in 10 minutes.
              </p>
              <Input
                id="bank-code"
                value={code}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                required
                disabled={busy}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, ""))
                }
              />
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="bank-password">Current password</Label>
              <Input
                id="bank-password"
                type="password"
                autoComplete="current-password"
                value={password}
                required
                disabled={busy}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          )}
        </div>
      )}
      <p className="text-xs leading-5 text-muted-foreground">
        Cibaura sends these details to Stripe to verify your account and deliver
        withdrawals. Only the bank name and final digits are kept in Cibaura.
        Changing this account does not start a withdrawal or change transfers
        already started.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          Cancel
        </Button>
        {step === "verify" ? (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setStep("details");
              setProof(null);
              setCode("");
              setError(null);
            }}
          >
            Edit details
          </Button>
        ) : null}
        <Button
          type="submit"
          disabled={
            busy ||
            (step === "verify" && (proof ? code.length !== 6 : !password))
          }
        >
          {busy
            ? "Saving…"
            : step === "details"
              ? "Review and verify"
              : proof
                ? "Verify and save bank account"
                : "Send verification code"}
        </Button>
      </div>
    </form>
  );
}
