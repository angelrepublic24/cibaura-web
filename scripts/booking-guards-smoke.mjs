import { translationHooks } from "./helpers/translation-fixture.mjs";
/** Component regression checks with omitted lifecycle fields, no API calls.
 * Transpile the real components; isolate their UI, form and network dependencies.
 * Run: node scripts/booking-guards-smoke.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
let inspectionsEnabled;
let uploads = { inFlight: false, rows: [] };
let uploadedShots = 0;
const stub = ({ children }) => React.createElement("div", null, children);
const mocks = {
  useBookingInspections: (_id, enabled) => {
    inspectionsEnabled = enabled;
    return { data: [] };
  },
  useNow: () => 0,
  useQueryClient: () => ({}),
  useMutation: () => ({}),
  useInspectionUploads: () => uploads,
  zodResolver: () => undefined,
  useForm: () => ({
    watch: () => false,
    register: () => ({}),
    handleSubmit: () => () => {},
    formState: { errors: {}, isDirty: false },
  }),
  requiredShotsUploaded: () => uploadedShots,
  REQUIRED_INSPECTION_LABELS: ["front", "rear", "left", "right", "interior", "odometer", "fuel"],
  FUEL_LEVEL_OPTIONS: [],
};

function load(file, extraExport = "") {
  const source = readFileSync(file, "utf8") + extraExport;
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,
    require: (name) => {
      if (name === "@/shared/i18n/use-translate") return translationHooks;
      if (name === "react" || name === "react/jsx-runtime")
        return require(name);
      return new Proxy({}, { get: (_target, key) => mocks[key] ?? stub });
    },
  });
  return exports;
}

const admin = load("src/modules/admin/components/order-lifecycle-cards.tsx");
const render = (component, props) =>
  renderToStaticMarkup(React.createElement(component, props));
for (const refs of [undefined, []]) {
  assert.match(
    render(admin.InspectionsCard, { bookingId: "fixture", refs }),
    /No check-in or check-out inspection yet/,
  );
  assert.equal(inspectionsEnabled, false);
}
assert.equal(render(admin.DepositCard, { currency: "USD" }), "");
assert.equal(render(admin.ClaimCard, { currency: "USD" }), "");
assert.equal(render(admin.SettlementCard, { currency: "USD" }), "");
const { DraftEditor } = load(
  "src/modules/agency/components/inspection-panel.tsx",
  "\nexport { DraftEditor };",
);
for (const deposit of [
  undefined,
  null,
  { status: "held" },
  { status: "pending_hold" },
]) {
  const html = render(DraftEditor, {
    booking: { id: "fixture", deposit },
    inspection: {
      id: "inspection",
      type: "checkin",
      media: [],
      odometerKm: null,
      fuelLevelEighths: null,
    },
  });
  assert.match(html, /Submit for customer confirmation/);
  assert.match(html, /Required photos uploaded \(0\/7\)/);
  assert.doesNotMatch(html, /All uploads finished/);
  if (deposit == null) assert.doesNotMatch(html, /Security deposit in place/);
  if (deposit?.status === "pending_hold")
    assert.match(html, /Security deposit not held yet/);
}
const checkout = () => render(DraftEditor, {
  booking: { id: "fixture", deposit: null },
  inspection: {
    id: "inspection", type: "checkout", media: [], odometerKm: 101, fuelLevelEighths: 5,
  },
});
assert.match(checkout(), /no active deposit hold/);
uploadedShots = 7;
uploads = { inFlight: true, rows: [] };
assert.match(checkout(), /Updating files/);
assert.doesNotMatch(checkout(), /All uploads finished/);
uploads = { inFlight: false, rows: [{ status: "error" }] };
assert.match(checkout(), /Retry or remove failed files/);
assert.doesNotMatch(checkout(), /All uploads finished/);
uploads = { inFlight: false, rows: [] };
assert.match(checkout(), /All uploads finished/);
console.log("booking-guards: inspection progress and lifecycle cases passed (synthetic props)");
