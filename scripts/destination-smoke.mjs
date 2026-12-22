import { translationHooks } from "./helpers/translation-fixture.mjs";
// Destination interactions with catalog fixtures and the actual shared date picker.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const require = createRequire(import.meta.url);
const countries = [
  { id: "do", code: "DO", name: "Dominican Republic" },
  { id: "us", code: "US", name: "United States" },
];
const cities = [
  {
    id: "sd",
    countryId: "do",
    regionId: "santo",
    slug: "santo-domingo",
    name: "Santo Domingo",
  },
  { id: "mi", countryId: "us", regionId: null, slug: "miami", name: "Miami" },
];
const regions = [
  {
    id: "santo",
    countryId: "do",
    slug: "santo-domingo",
    name: "Santo Domingo",
    kind: "province",
  },
];
let countryValue = "",
  regionValue = "";
let focusedTrigger;
let states = [],
  index = 0,
  countryData = countries,
  cityValue = "";
const react = {
  ...require("react"),
  useState: (initial) => {
    const slot = index++;
    if (!(slot in states))
      states[slot] = typeof initial === "function" ? initial() : initial;
    return [
      states[slot],
      (value) => {
        states[slot] =
          typeof value === "function" ? value(states[slot]) : value;
      },
    ];
  },
  useMemo: (factory) => factory(),
  useCallback: (fn) => fn,
  useRef: (value) => ({ current: value }),
  useEffect: () => {},
};
function load(file, modules = {}) {
  const exports = {};
  runInNewContext(
    ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    {
      exports,
      URLSearchParams,
      document: {
        getElementById: (id) => ({
          focus: () => {
            focusedTrigger = id;
          },
        }),
      },
      require: (name) =>
        name === "@/shared/i18n/use-translate" ? translationHooks :
        name in modules
          ? modules[name]
          : name === "react"
            ? react
            : name === "react/jsx-runtime"
              ? require(name)
              : new Proxy({}, { get: () => "stub" }),
    },
  );
  return exports;
}
const domain = load("src/shared/types/domain.ts");
const wire = load("src/shared/api/wire.ts", {
  zod: require("zod"),
  "@/shared/types/domain": domain,
});
// `cars.schema.ts` validates the query string with zod; the loader stubs every
// module it is not handed, and a stubbed `z` fails at module evaluation.
const carsSchema = load("src/modules/cars/schema/cars.schema.ts", {
  zod: require("zod"),
  "@/shared/utils/dates": load("src/shared/utils/dates.ts"),
  "@/shared/api/wire": wire,
});
const carsHelper = load("src/modules/cars/helpers/cars.helper.ts", {
  "@/lib/config": { API_URL: "" },
  "@/shared/utils/money": { wholeUnitsToCents: (value) => value * 100 },
  "@/modules/cars/schema/cars.schema": carsSchema,
});
assert(carsHelper.hasUniqueCitySlug(cities[0], cities));
assert(
  !carsHelper.hasUniqueCitySlug(cities[0], [
    ...cities,
    { ...cities[0], id: "duplicate" },
  ]),
);
const { DestinationFields } = load(
  "src/modules/cars/components/destination-fields.tsx",
  {
    "@/modules/cars/helpers/cars.helper": carsHelper,
    // The component reads the catalog through hooks now; the fixtures stand
    // in for the three it calls.
    "@/modules/catalog/hooks/catalog.hook": {
      useCountries: () => ({ data: countryData }),
      useCities: () => ({ data: cities }),
      useRegions: () => ({ data: regions }),
    },
  },
);
const render = () => {
  index = 0;
  return DestinationFields({
    country: countryValue,
    region: regionValue,
    onCountryChange: (value) => {
      countryValue = value;
      regionValue = "";
      cityValue = "";
    },
    onRegionChange: (value) => {
      regionValue = value;
      cityValue = "";
    },
    city: cityValue,
    onCityChange: (value) => {
      cityValue = value;
    },
  });
};
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== "object") return [];
  return [tree, ...[].concat(tree.props?.children ?? []).flatMap(nodes)];
}
const find = (tree, predicate) => nodes(tree).find(predicate);
let tree = render();
find(tree, (node) => node.props?.id === "hero-country").props.onChange({
  target: { value: "DO" },
});
tree = render();
assert(
  nodes(tree).some(
    (node) => node.type === "option" && node.props.value === "santo-domingo",
  ),
);
assert(
  !nodes(tree).some(
    (node) => node.type === "option" && node.props.value === "miami",
  ),
);
cityValue = "santo-domingo";
find(tree, (node) => node.props?.id === "hero-country").props.onChange({
  target: { value: "US" },
});
assert.equal(cityValue, "", "country change clears city");
countryData = [countries[0]];
states = [];
tree = render();
assert.equal(
  find(tree, (node) => node.props?.id === "hero-country").props.readOnly,
  true,
);
/*
 * BUG-008: a single market is a SELECTION, not a caption. With one country
 * and nothing chosen yet — which is what `/cars/all` hands the component —
 * region and city must be usable, because the readOnly country box is not a
 * control the user could operate to enable them.
 */
countryValue = "";
regionValue = "";
states = [];
tree = render();
assert.equal(
  find(tree, (node) => node.props?.id === "hero-country").props.readOnly,
  true,
);
// Falsy, not strictly `false`: the expression ORs the query flags, which the
// fixtures leave undefined. Before the fix `!country` short-circuited it to a
// hard `true`.
assert(
  !find(tree, (node) => node.props?.id === "hero-region").props.disabled,
  "the region field follows the resolved country",
);
assert(
  !find(tree, (node) => node.props?.id === "hero-city").props.disabled,
  "the city field follows the resolved country",
);
assert(
  nodes(tree).some(
    (node) => node.type === "option" && node.props.value === "santo-domingo",
  ),
  "and its cities are listed, not an empty dropdown",
);
const params = carsHelper;
const catalog = params.carCatalogParams("santo-domingo", {
  from: "2026-12-01",
  to: "2026-12-03",
  priceMin: 10,
});
assert.equal(catalog.city, "santo-domingo");
assert.equal(catalog.priceMinCents, 1000);
assert(!("start" in catalog) && !("end" in catalog));
// The actual homepage uses the shared picker, not native date inputs.
const dates = load("src/shared/utils/dates.ts");
const picker = load("src/shared/components/date-range-picker.tsx", {
  "@/shared/utils/dates": dates,
  "@/lib/utils": { cn: (...values) => values.filter(Boolean).join(" ") },
});
const filters = carsHelper;
let navigation;
const marketplace = load("src/modules/cars/helpers/marketplace-destinations.ts", {
  "./cars.helper": carsHelper,
});
const { HomeDestination } = load("src/modules/cars/components/home-destination.tsx", {
  "../helpers/marketplace-destinations": marketplace,
  "@/modules/catalog/hooks/catalog.hook": {
    useCountries: () => ({data: countryData}),
    useCities: () => ({data: cities}),
    useRegions: () => ({data: regions}),
  },
});
const { HeroSearch } = load("src/modules/cars/components/hero-search.tsx", {
  zustand: { create(init) {
    const store = require("zustand/vanilla").createStore(init);
    return Object.assign(() => store.getState(), store);
  } },
  "@/modules/catalog/hooks/catalog.hook": {
    useCountries: () => ({ data: countryData }),
  },
  "./home-destination": { HomeDestination },
  "next/navigation": {
    useRouter: () => ({
      push: (url) => {
        navigation = url;
      },
    }),
  },
  "@/modules/cars/helpers/cars.helper": carsHelper,
  "@/shared/utils/dates": {
    ...dates,
    todayIso: () => "2026-09-27",
    businessTodayIso: () => "2026-09-27",
  },
  "@/shared/types/domain": { CAR_CATEGORIES: [] },
  "@/lib/utils": { cn: (...values) => values.join(" ") },
  "@/shared/components/date-range-picker": picker,
});
const home = () => {
  index = 0;
  return HeroSearch();
};
countryData = countries;
states = [];
tree = home();
assert(!nodes(tree).some((node) => node.props?.type === "date"));
assert(find(tree, (node) => node.props?.type === "submit").props.disabled);
assert.equal(
  find(tree, (node) => node.props?.type === "submit").props["aria-label"],
  "Choose a country",
);
function locationField(){return find(tree, node => node.type === HomeDestination).props;}
locationField().onSelect({country:"DO",region:"",city:""});
tree = home();
tree.props.onSubmit({ preventDefault() {} });
assert.equal(navigation, "/cars/all?country=DO");
locationField().onSelect({country:"DO",region:"",city:"santo-domingo"});
tree = home();
tree.props.onSubmit({ preventDefault() {} });
assert.equal(navigation, "/cars/santo-domingo?country=DO");
find(tree, (node) => node.props?.id === "hero-from").props.onClick();
tree = home();
let calendar = find(tree, (node) => node.type === picker.DateRangePicker);
assert(calendar);
assert.equal(calendar.props.locale, "en-GB");
calendar.props.onChange({ from: "2026-10-03", to: "" });
tree = home();
assert.equal(
  find(tree, (node) => node.props?.type === "submit").props["aria-label"],
  "Choose return date",
);
find(tree, (node) => node.props?.id === "hero-to").props.onClick();
tree = home();
calendar = find(tree, (node) => node.type === picker.DateRangePicker);
assert.equal(calendar.props.editing, "to");
calendar.props.onChange({ from: "2026-10-03", to: "2026-10-05" });
assert.equal(focusedTrigger, "hero-to");
// Unmount the form for sign-in. Only the public search fields should survive.
states = [];
tree = home();
assert(
  find(tree, (node) => node.props?.["aria-label"] === "Return: 05/10/2026"),
);
tree.props.onSubmit({ preventDefault() {} });
assert.equal(
  navigation,
  "/cars/santo-domingo?country=DO&from=2026-10-03&to=2026-10-05",
);
// The actual parent owns cascades; country and region survive search navigation.
locationField().onSelect({country:"DO",region:"santo-domingo",city:""});
tree = home();
function choosePlace(query, key) {
  const control = find(tree, node => node.type === HomeDestination);
  const show = () => {index = 8; return HomeDestination(control.props)};
  const trigger = find(show(), node => node.props?.["aria-controls"] === "pickup-places");
  if(!trigger.props["aria-expanded"]) trigger.props.onClick();
  find(show(), node => node.props?.type === "search").props.onChange({target:{value:query}});
  const options = nodes(show()).filter(n => n.props?.["data-location"]);
  if(key === null) {assert.equal(options.length,0); return}
  const choice = options.find(n=>n.key===key);
  assert.ok(choice, "Destination not offered: " + query);
  choice.props.onClick();
}
choosePlace("Madrid", null);
choosePlace("Santo Domingo","santo");
tree=home();
assert.equal(locationField().city,"");
assert.equal(locationField().region,"santo-domingo");
tree.props.onSubmit({preventDefault() {}});
assert(navigation.startsWith("/cars/all?country=DO&region=santo-domingo&"));
choosePlace("sdq","sd");
tree=home();
assert.equal(locationField().city,"santo-domingo");
assert.equal(locationField().region,"");
choosePlace("United States","us");
tree=home();
assert.equal(locationField().city,"");
assert.equal(locationField().region,"");
assert.equal(locationField().country,"US");
assert.equal(marketplace.places([{...cities[0],countryId:"us"}],countries)[0].airport, undefined);
assert.equal(marketplace.places([...cities,{...cities[0],id:"duplicate"}],countries).length,1);
assert.equal(marketplace.matchesMarket(countries[0],marketplace.foldPlace("República Dominicana")),true);
assert.equal(
  params.carCatalogParams("all", { country: "DO", region: "santo-domingo" })
    .country,
  "DO",
);
assert.equal(
  params.carSearchParams("all", {
    country: "DO",
    region: "santo-domingo",
    from: "2026-10-03",
    to: "2026-10-05",
  }).region,
  "santo-domingo",
);
countryValue = "DO";
regionValue = "santo-domingo";
tree = render();
assert.equal(
  find(tree, (node) => node.props?.htmlFor === "hero-region").props.children,
  "Province",
);
assert(
  nodes(tree).some(
    (node) => node.type === "option" && node.props.value === "santo-domingo",
  ),
);
countryValue = "US";
regionValue = "";
tree = render();
assert(
  nodes(tree).some(
    (node) => node.type === "option" && node.props.value === "miami",
  ),
  "unassigned cities remain selectable without a region",
);
assert(
  carsHelper.hasUniqueCitySlug(cities[0], [
    ...cities,
    { ...cities[0], id: "other", countryId: "us" },
  ]),
  "country scopes duplicate city slugs",
);
regions.push({
  id: "capital",
  countryId: "do",
  slug: "capital",
  name: "Capital",
  kind: "capital_district",
});
countryValue = "DO";
regionValue = "";
tree = render();
assert.equal(
  find(tree, (node) => node.props?.htmlFor === "hero-region").props.children,
  "Region",
);
regionValue = "capital";
tree = render();
assert.equal(
  find(tree, (node) => node.props?.htmlFor === "hero-region").props.children,
  "Capital district",
);
regions.pop();
// Endpoint editing preserves the other date, opens its month and keeps boundaries.
function edit(endpoint, value, day, blocked = () => false) {
  states = [];
  index = 0;
  let changed;
  const result = picker.DateRangePicker({
    editing: endpoint,
    value,
    minDate: "2026-09-27",
    locale: "en-GB",
    isDayBlocked: blocked,
    onChange: (next) => {
      changed = next;
    },
  });
  const button = find(result, (node) => node.props?.["data-date"] === day);
  assert(button, "the calendar opens on the edited endpoint's month");
  if (!button.props.disabled) button.props.onClick();
  return { changed, disabled: button.props.disabled };
}
let result = edit("to", { from: "2026-10-03", to: "2026-12-05" }, "2026-12-08");
assert.equal(result.changed.from, "2026-10-03");
assert.equal(result.changed.to, "2026-12-08");
result = edit("from", { from: "2026-10-03", to: "2026-10-05" }, "2026-10-04");
assert.equal(result.changed.to, "2026-10-05");
result = edit("from", { from: "2026-10-03", to: "2026-10-05" }, "2026-10-06");
assert.equal(result.changed.from, "2026-10-06");
assert.equal(result.changed.to, "");
assert(
  edit("to", { from: "2026-10-03", to: "2026-10-05" }, "2026-10-03").disabled,
);
result = edit("to", { from: "", to: "" }, "2026-09-28");
assert.equal(result.changed.from, "");
assert.equal(result.changed.to, "2026-09-28");
result = edit("to", { from: "2026-10-31", to: "" }, "2026-11-01");
assert.equal(result.changed.to, "2026-11-01");
states = [];
tree=home();
locationField().onSelect({country:"DO",region:"",city:"santo-domingo"});
find(tree, node=>node.props?.id==="hero-from").props.onClick();
tree = home();
find(tree, (node) => node.type === picker.DateRangePicker).props.onChange({
  from: "2026-10-06",
  to: "",
});
tree = home();
assert(find(tree, (node) => node.props?.["aria-label"] === "Pickup: 06/10/2026"));
assert(
  find(tree, (node) => node.props?.role === "status").props.children.includes(
    "Choose a new return",
  ),
);
assert(find(tree, (node) => node.props?.type === "submit").props.disabled);
find(tree, (node) => node.props?.id === "hero-to").props.onClick();
tree = home();
find(tree, (node) => node.props?.children === "Any dates").props.onClick();
tree = home();
assert(find(tree, (node) => node.props?.["aria-label"] === "Pickup: Any date"));
assert(find(tree, (node) => node.props?.["aria-label"] === "Return: Any date"));
assert(!find(tree, (node) => node.props?.type === "submit").props.disabled);
assert.equal(focusedTrigger, "hero-to");
// Keep car-detail half-open occupied boundaries unchanged.
states = [];
index = 0;
let range;
const occupied = picker.blockedDayPredicate([
  { start: "2026-10-05", end: "2026-10-07" },
]);
tree = picker.DateRangePicker({
  value: { from: "2026-10-03", to: "" },
  onChange: (next) => {
    range = next;
  },
  minDate: "2026-10-01",
  maxDate: "2026-10-31",
  isDayBlocked: occupied,
  locale: "en-GB",
});
const boundary = find(tree, (node) =>
  node.props?.["aria-label"]?.startsWith("Monday, 5 October 2026"),
);
assert(boundary && !boundary.props.disabled);
boundary.props.onClick();
assert.equal(range.to, "2026-10-05");
const endpointBoundary = edit(
  "to",
  { from: "2026-10-03", to: "2026-10-04" },
  "2026-10-05",
  occupied,
);
assert.equal(endpointBoundary.changed.to, "2026-10-05");
assert(
  edit("to", { from: "2026-10-03", to: "2026-10-04" }, "2026-10-06", occupied)
    .disabled,
);
const afterBoundary = find(tree, (node) =>
  node.props?.["aria-label"]?.startsWith("Tuesday, 6 October 2026"),
);
assert(afterBoundary.props.disabled);
console.log(
  "Destination smoke: country/city, ambiguous slugs, optional date browse, shared picker, day/month display, independent endpoint editing, month selection, trigger focus restoration, incomplete-range feedback and half-open blocked boundaries passed (fixtures).",
);

// Results opt in to atomic cascades and region labels; homepage stays unchanged.
regions.push(
  {
    id: "nj",
    countryId: "us",
    slug: "new-jersey",
    name: "New Jersey",
    kind: "state",
  },
  {
    id: "de",
    countryId: "us",
    slug: "delaware",
    name: "Delaware",
    kind: "state",
  },
);
cities.push(
  {
    id: "nj-city",
    countryId: "us",
    regionId: "nj",
    name: "Newark",
    slug: "newark",
  },
  {
    id: "de-city",
    countryId: "us",
    regionId: "de",
    name: "Newark",
    slug: "newark-de",
  },
);
countryData = countries;
let selection = { country: "US", region: "", city: "newark" };
const renderResultsDestination = () =>
  DestinationFields({
    ...selection,
    idPrefix: "sr",
    showCityRegions: true,
    onDestinationChange: (next) => {
      selection = next;
    },
  });
const labelText = (node) =>
  Array.isArray(node)
    ? node.map(labelText).join("")
    : typeof node === "string"
      ? node
      : node?.props
        ? labelText(node.props.children)
        : "";
tree = renderResultsDestination();
assert.equal(
  labelText(
    find(
      tree,
      (node) => node.type === "option" && node.props.value === "newark",
    ),
  ),
  "Newark, New Jersey",
);
assert.equal(
  labelText(
    find(
      tree,
      (node) => node.type === "option" && node.props.value === "newark-de",
    ),
  ),
  "Newark, Delaware",
);
find(tree, (node) => node.props?.id === "sr-region").props.onChange({
  target: { value: "delaware" },
});
assert.equal(selection.city, "");
assert.equal(selection.country, "US");
tree = renderResultsDestination();
assert.equal(
  labelText(
    find(
      tree,
      (node) => node.type === "option" && node.props.value === "newark-de",
    ),
  ),
  "Newark",
);
assert(
  !find(
    tree,
    (node) => node.type === "option" && node.props.value === "newark",
  ),
);
find(tree, (node) => node.props?.id === "sr-city").props.onChange({
  target: { value: "newark-de" },
});
assert.equal(selection.city, "newark-de");
tree = renderResultsDestination();
find(tree, (node) => node.props?.id === "sr-country").props.onChange({
  target: { value: "DO" },
});
assert.equal(selection.country, "DO");
assert.equal(selection.region, "");
assert.equal(selection.city, "");
console.log(
  "Results destination smoke: 10 cascade and Newark assertions passed (fixtures).",
);

// ── URL filter parsing: degrade, never explode ─────────────────────────────
// The query string is the least trusted input in the web app, and it becomes
// a TanStack cache key and an API query string. These lock the contract the
// zod schemas in `modules/cars/schema/cars.schema.ts` have to keep: malformed input
// yields `undefined`, nothing throws, and the permissive numeric grammar the
// live URLs already rely on stays permissive.
const agencyFilters = load(
  "src/modules/agencies/helpers/agencies-filters.helper.ts",
  {
    "@/modules/cars/helpers/cars.helper": carsHelper,
    "@/modules/cars/schema/cars.schema": carsSchema,
    zod: require("zod"),
  },
);
let parserChecks = 0;
const parsed = (sp) => {
  parserChecks++;
  return filters.parseCarFilters(sp);
};

// Unparseable numbers mean "no filter" — they never become 0.
for (const value of [undefined, "", "   ", "abc", "2022abc", "1,000"]) {
  assert.equal(parsed({ year_min: value }).yearMin, undefined);
}
// Blank text means "no filter"; anything else is passed through verbatim.
for (const value of [undefined, "", "   "]) {
  assert.equal(parsed({ make: value }).make, undefined);
}
assert.equal(parsed({ category: "banana" }).category, "banana");
// Non-finite never reaches the wire: it would also collide with null in the
// query-key hash.
for (const value of ["Infinity", "-Infinity", "NaN", "1e309"]) {
  assert.equal(parsed({ page: value }).page, undefined);
}
// ...but the grammar `Number()` accepts stays accepted, zero included.
assert.equal(parsed({ page: "0" }).page, 0);
assert.equal(parsed({ year_min: "-3" }).yearMin, -3);
assert.equal(parsed({ year_max: "2024.9" }).yearMax, 2024.9);
assert.equal(parsed({ price_min: "0x10" }).priceMin, 16);
assert.equal(parsed({ price_max: " 7 " }).priceMax, 7);
// Repeated parameters: Next hands over an array, the first entry wins.
assert.equal(parsed({ make: ["toyota", "honda"] }).make, "toyota");
assert.equal(parsed({ make: ["", "honda"] }).make, undefined);
assert.equal(parsed({ year_min: ["5", "9"] }).yearMin, 5);
// Trimming, and the country-only upper-casing.
assert.equal(parsed({ make: " toyota " }).make, "toyota");
assert.equal(parsed({ country: " do " }).country, "DO");
assert.equal(parsed({ region: " Cibao " }).region, "Cibao");
// Dates are a SHAPE check: the backend owns the calendar.
assert.equal(parsed({ from: " 2026-08-01 " }).from, "2026-08-01");
assert.equal(parsed({ from: "2026-13-45" }).from, "2026-13-45");
assert.equal(parsed({ from: "2026-8-1" }).from, undefined);
// Enums are exact and case-sensitive, and nothing throws on junk.
assert.equal(
  agencyFilters.parseAgencyCarFilters({ sort: " year_desc " }).sort,
  "year_desc",
);
assert.equal(
  agencyFilters.parseAgencyCarFilters({ sort: "YEAR_DESC" }).sort,
  undefined,
);
const directory = agencyFilters.parseAgencyDirectoryFilters({q:"  Palma & Co. ",city:"punta-cana",sort:"name",page:"2"});
assert.equal(directory.q,"Palma & Co.");
assert.equal(agencyFilters.agencyDirectoryFiltersToSearchParams(directory).toString(),"q=Palma+%26+Co.&city=punta-cana&sort=name&page=2");
assert.equal(agencyFilters.parseAgencyDirectoryFilters({q:"  "}).q,undefined);
assert.equal(agencyFilters.parseAgencyDirectoryFilters({q:"a".repeat(128)}).q.length,80);
assert.equal(
  agencyFilters.parseAgencyDirectoryFilters({ sort: ["top_rated", "x"] }).sort,
  "top_rated",
);
// A storefront is a catalog: dates never survive it.
assert.equal(
  agencyFilters.parseAgencyCarFilters({ from: "2026-08-01", to: "2026-08-05" })
    .from,
  undefined,
);
// The whole bag of hostile values at once, on every known key, must not throw.
const HOSTILE = [
  undefined,
  "",
  "   ",
  "<script>",
  "💥",
  "null",
  "Infinity",
  "0x10",
  [],
  ["a", "b"],
];
const PARAM_KEYS = [
  "country",
  "region",
  "from",
  "to",
  "make",
  "model",
  "year_min",
  "year_max",
  "color",
  "category",
  "transmission",
  "price_min",
  "price_max",
  "page",
  "branch",
  "sort",
  "city",
];
for (const value of HOSTILE) {
  const sp = Object.fromEntries(PARAM_KEYS.map((key) => [key, value]));
  parsed(sp);
  agencyFilters.parseAgencyCarFilters(sp);
  agencyFilters.parseAgencyDirectoryFilters(sp);
  parserChecks += 2;
}
console.log(
  `URL filter smoke: ${parserChecks} parses degraded safely; no input threw.`,
);

// ── Which ranges may be SEARCHED ───────────────────────────────────────────
// BUG-010: the parser keeps the dates (degrading them would answer a
// different question silently); this is the rule that decides whether they
// can be acted on. `today` is passed explicitly so the assertions do not
// depend on the day the suite runs.
const TODAY = "2026-10-30";
let rangeChecks = 0;
const problem = (from, to) => {
  rangeChecks++;
  return carsHelper.carSearchRangeProblem({ from, to }, TODAY);
};
// No dates at all is a legitimate question: browse the catalogue.
assert.equal(problem(undefined, undefined), null);
assert.equal(problem("", ""), null);
// Half a window is not a window.
assert.equal(problem("2026-11-01", undefined), "incomplete");
assert.equal(problem(undefined, "2026-11-05"), "incomplete");
// Yesterday cannot be picked up, whatever the return says.
assert.equal(problem("2026-10-29", "2026-11-05"), "past");
assert.equal(problem("2020-01-01", "2020-01-05"), "past");
// TODAY is allowed — a same-day pickup is a real booking.
assert.equal(problem(TODAY, "2026-10-31"), null);
// A return on or before the pickup is not a short rental.
assert.equal(problem("2026-11-05", "2026-11-05"), "backwards");
assert.equal(problem("2026-11-05", "2026-11-01"), "backwards");
// The ordinary case.
assert.equal(problem("2026-11-01", "2026-11-05"), null);
// `canSearchDates` is the same rule, plus "both endpoints are present".
assert.equal(carsHelper.canSearchDates({}, TODAY), false);
assert.equal(
  carsHelper.canSearchDates({ from: "2026-10-29", to: "2026-11-05" }, TODAY),
  false,
);
assert.equal(
  carsHelper.canSearchDates({ from: "2026-11-01", to: "2026-11-05" }, TODAY),
  true,
);
rangeChecks += 3;
console.log(
  `Date range smoke: ${rangeChecks} ranges classified (past, backwards, incomplete and valid).`,
);
