import type { City, Country } from "@/shared/types/domain";

// Optional regional artwork and airport search aliases. Only the live catalog
// supplies countries, cities and their identifiers. A match means a city,
// never a promise of terminal delivery.
const artwork: Record<string, [string, string]> = {
  "DO/punta-cana": ["d0", "PUJ"],
  "DO/santo-domingo": ["d1", "SDQ"],
  "DO/puerto-plata": ["d2", "POP"],
  "DO/la-romana": ["d3", "LRM"],
  "DO/samana": ["d4", "AZS"],
  "DO/santiago": ["d5", "STI"],
  "DO/santiago-de-los-caballeros": ["d5", "STI"],
};

export const foldPlace = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function places(cities: City[], countries: Country[]) {
  const byId = new Map(countries.map((country) => [country.id, country]));
  // A city slug is scoped to its country in the car search URL.
  const key = (city: City) => city.countryId + "/" + city.slug;
  const counts = new Map<string, number>();
  for (const city of cities) {
    counts.set(key(city), (counts.get(key(city)) ?? 0) + 1);
  }
  return cities.flatMap((city) => {
    const country = byId.get(city.countryId);
    if (!country || counts.get(key(city)) !== 1) return [];
    const [art, airport] = artwork[country.code + "/" + city.slug] ?? [];
    return [{ city, country, art, airport }];
  });
}

export function matchesMarket(country: Country, query: string) {
  return (
    foldPlace(country.name).includes(query) ||
    country.code.toLowerCase() === query ||
    (country.code === "DO" && (query === "rd" || "republica dominicana".includes(query)))
  );
}
