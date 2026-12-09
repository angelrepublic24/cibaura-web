import { z } from "zod";

export const bankAccountSetupSchema = z.object({
  country: z.literal("DO"),
  currency: z.literal("DOP"),
  entityType: z.enum(["company", "individual"]),
  identityNumberOnFile: z.boolean(),
  identityDefaults: z.object({
    legalName: z.string(),
    addressLine1: z.string(),
  }),
  fields: z.array(
    z.object({
      key: z.enum(["account_number", "routing_number", "branch_number"]),
      label: z.string(),
      minLength: z.number().int().min(0),
      maxLength: z.number().int().max(100),
      pattern: z.string(),
      placeholder: z.string(),
    }),
  ),
});
export type BankAccountSetup = z.infer<typeof bankAccountSetupSchema>;
export interface BankAccountDraft {
  country: "DO";
  accountType: "checking" | "savings";
  identity: {
    legalName: string;
    givenName: string;
    surname: string;
    addressLine1: string;
    city: string;
    region: string;
    postalCode: string;
    idNumber: string;
  };
  fields: Record<string, string>;
}
export const emptyBankDraft = (): BankAccountDraft => ({
  country: "DO",
  accountType: "savings",
  identity: {
    legalName: "",
    givenName: "",
    surname: "",
    addressLine1: "",
    city: "",
    region: "",
    postalCode: "",
    idNumber: "",
  },
  fields: {},
});

export function bankDraftError(
  spec: BankAccountSetup,
  draft: BankAccountDraft,
  confirmation: string,
): string | null {
  for (const field of spec.fields) {
    const value = (draft.fields[field.key] ?? "").trim();
    if (
      value.length < field.minLength ||
      value.length > field.maxLength ||
      !new RegExp(`^(?:${field.pattern})$`).test(value)
    )
      return `Check ${field.label.toLowerCase()}.`;
  }
  if (
    !draft.fields.account_number ||
    draft.fields.account_number.trim() !== confirmation.trim()
  )
    return "The account numbers must match.";
  const person = draft.identity;
  if (
    spec.entityType === "company"
      ? !person.legalName.trim()
      : !person.givenName.trim() || !person.surname.trim()
  )
    return "Enter the legal account holder name.";
  if (person.addressLine1.trim().length < 5 || person.city.trim().length < 2)
    return "Enter the account holder address and city.";
  if (!spec.identityNumberOnFile && !person.idNumber.trim())
    return spec.entityType === "company"
      ? "Enter the business RNC."
      : "Enter your Dominican identity number.";
  if (
    person.idNumber.trim() &&
    !(spec.entityType === "company" ? /^\d{9}(\d{2})?$/ : /^\d{11}$/).test(
      person.idNumber.replace(/[-\s]/g, ""),
    )
  )
    return "Check the Dominican identity or tax number.";
  return null;
}
