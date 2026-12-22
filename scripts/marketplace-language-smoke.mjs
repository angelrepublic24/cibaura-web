import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceLoader, find, text } from "./helpers/source-runtime.mjs";
import { englishCopy, spanishCopy } from "./helpers/translation-fixture.mjs";

const catalog = JSON.parse(readFileSync("src/shared/i18n/es.json", "utf8"));
const tokens = (value) => (value.match(/\{\d+\}/g) ?? []).sort();
for (const [en, es] of Object.entries(catalog)) {
  assert(es.trim(), en);
  assert.deepEqual(tokens(en), tokens(es), en);
}
assert.equal(englishCopy("Sign In"), "Sign In");
assert.equal(spanishCopy("Sign In"), "Iniciar sesión");
assert.equal(spanishCopy("Start {0}", "Home {1}"), "Iniciar Home {1}");
assert.equal(spanishCopy("constructor"), "constructor");
assert.equal(spanishCopy("customer_001"), "customer_001");
assert.equal(spanishCopy(undefined), undefined);
for (const key of [
  "My fleet", "Check-in", "Check-out", "Manager", "Sales", "Create account",
  "Cancel booking", "Retained amount", "Security deposit", "Clear filters",
]) assert.notEqual(spanishCopy(key), key, key);

assert.equal(spanishCopy("Open workspace menu"), "Abrir menú de trabajo");
assert.equal(spanishCopy("Close workspace menu"), "Cerrar menú de trabajo");
assert.equal(spanishCopy("Schedule for {0}", "22 dic"), "Agenda del 22 dic");
assert.equal(spanishCopy("Show photo {0}", 2), "Mostrar foto 2");
assert.equal(spanishCopy("Photos of {0}", "Home"), "Fotos de Home");
assert.equal(spanishCopy("No photos or videos were attached."), "No se adjuntaron fotos ni videos.");
assert.equal(spanishCopy("Inspect the vehicle at return"), "Revisa el vehículo al recibirlo");
assert.equal(spanishCopy("Inspect the vehicle at pickup"), "Revisa el vehículo al entregarlo");

const base = {
  tier: "free", isLate: false, freeUntil: "2026-12-22T16:00:00Z", currency: "USD",
  refundCents: 17250, retainedCents: 0,
};
const late = { ...base, tier: "late", isLate: true, freeUntil: null, refundCents: 13800, retainedCents: 3450 };

function dialog({ shown = base, next = base, available = true, refreshed = true } = {}) {
  const posts = [];
  const query = {
    data: shown, isSuccess: available, isError: !available, isLoading: false, fetchStatus: "idle",
    refetch: async () => ({ data: next, isSuccess: refreshed, fetchStatus: "idle" }),
  };
  const mocks = {
    react: {
      useEffect: () => {},
      useRef: (current) => ({ current }),
      useState: (initial) => [initial, () => {}],
    },
    "react-hook-form": {
      useForm: () => ({
        handleSubmit: (fn) => fn, register: () => ({}), formState: { errors: {} },
      }),
    },
    "@hookform/resolvers/zod": { zodResolver: () => {} },
    "next/link": { default: "a" },
    "lucide-react": { AlertTriangle: "span" },
    "@/modules/bookings/hooks/bookings.hook": {
      useCancelBooking: () => ({ isPending: false, mutate: (reason) => posts.push(reason) }),
      useCancellationQuote: () => query,
    },
    "@/modules/bookings/schema/bookings.schema": { BOOKING_REASON_MAX: 160 },
    "@/shared/i18n/use-translate": { useTranslate: () => spanishCopy },
    "@/shared/api/errors": { API_ERROR_CODES: {}, isApiErrorCode: () => false, getErrorMessage: () => 'Offline' },
    "@/shared/utils/money": { formatMoneyCents: (cents, currency) => currency + " " + (cents / 100).toFixed(2) },
  };
  for (const component of ["Button", "Dialog", "Label", "Skeleton", "Textarea"]) {
    const tag = component.toLowerCase();
    mocks["@/shared/components/ui/" + tag] = { [component]: tag };
  }
  const { CancelBookingDialog } = sourceLoader(mocks)("src/modules/bookings/components/cancel-booking-dialog.tsx");
  const result = CancelBookingDialog({
    open: true, onClose() {},
    booking: { id: "synthetic", agency: { name: "Home" }, state: "accepted", car: { make: "Fleet", model: "Test", year: 2026 } },
  });
  const submit = find(result, (node) => node.type === "form")?.props.onSubmit;
  const disabled = find(result, (node) => node.props?.type === "submit")?.props.disabled;
  return { posts, disabled, result, submit: () => submit({ reason: "test" }) };
}

const ok = dialog();
assert.equal(ok.disabled, false);
assert.match(text(ok.result), /USD 172\.50/);
assert.match(text(ok.result), /Reembolso o liberación/);
assert.match(ok.result.props.description, /Fleet Test 2026 · Home/);
await Promise.all([ok.submit(), ok.submit()]);
assert.deepEqual(ok.posts, ["test"]);
const rejected = dialog({ available: false });
assert.equal(rejected.disabled, true);
assert.match(text(rejected.result), /No pudimos calcular tu reembolso/);
assert.doesNotMatch(text(rejected.result), /Offline/);
await rejected.submit();
assert.deepEqual(rejected.posts, []);
for (const options of [
  { next: late }, { next: { ...base, retainedCents: 1 } }, { next: { ...base, refundCents: 100 } },
  { next: { ...base, currency: "EUR" } }, { next: { ...base, freeUntil: null } },
  { next: { ...base, tier: "closed" } }, { refreshed: false },
]) {
  const check = dialog(options);
  await check.submit();
  assert.deepEqual(check.posts, [], JSON.stringify(options));
}
const reviewed = dialog({ shown: late, next: late });
assert.match(text(reviewed.result), /USD 138\.00/);
assert.match(text(reviewed.result), /USD 34\.50/);
await reviewed.submit();
assert.deepEqual(reviewed.posts, ["test"]);
console.log("Language catalog and cancellation dialog passed with synthetic quotes.");
