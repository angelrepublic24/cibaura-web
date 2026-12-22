export type FilterValues = Record<string, string>;
export type FilterOption = { value: string; label: string };
export type FilterField = {
  key: string;
  label: string;
  options: FilterOption[];
  /** Branch names and other catalog values should stay exactly as entered. */
  preserveOptionLabels?: boolean;
  defaultValue?: string;
  allLabel?: string;
};

export function choices(values: readonly string[]): FilterOption[] {
  return Array.from(new Set(values)).map((value) => ({
    value,
    label: value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " "),
  }));
}

export function activeFields(fields: FilterField[], values: FilterValues) {
  return fields.filter((f) => (values[f.key] ?? "") !== (f.defaultValue ?? ""));
}

export function filterDefaults(fields: FilterField[]): FilterValues {
  return Object.fromEntries(fields.map((f) => [f.key, f.defaultValue ?? ""]));
}

export function normalized(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// A plate may be entered with or without the printed separators.
export function matchesSearch(
  search: string,
  parts: readonly (string | number | null | undefined)[],
) {
  const tokens = normalized(search).split(" ");
  const text = normalized(parts.filter((p) => p != null).join(" "));
  const words = text.split(" ");
  return tokens.every((token) => words.some((word) => word.includes(token)));
}

export const statusOptions = choices(["active", "paused", "draft"]);
export const pickupOptions = [
  { value: "branch_pickup", label: "At branch" },
  { value: "delivery", label: "Delivery" },
];

export function matchesVehicle(
  car: {
    make?: { name: string };
    model?: { name: string };
    plate?: string | null;
    year: number;
    color: string;
    category: string;
    status: string;
    transmission: string;
    branchId: string;
  },
  search: string,
  filters: FilterValues,
) {
  return (
    (!filters.status || car.status === filters.status) &&
    (!filters.branch || car.branchId === filters.branch) &&
    (!filters.category || car.category === filters.category) &&
    (!filters.transmission || car.transmission === filters.transmission) &&
    matchesSearch(search, [
      car.make?.name,
      car.model?.name,
      car.year,
      car.color,
      car.plate,
      car.plate?.replace(/[^\p{L}\p{N}]/gu, ""),
    ])
  );
}
