import messages from "./es.json";

type Catalog = Readonly<Record<string, string>>;
const spanish: Catalog = messages;

/**
 * Translate product copy at render time, never the stored or wire value.
 * Lookup happens before replacing parameters. For example, an agency called
 * "Home" remains "Home" even inside a translated sentence.
 */
function translator(catalog?: Catalog) {
  function translate(source: string, ...params: readonly unknown[]): string;
  function translate<T>(source: T): T;
  function translate(source: unknown, ...params: readonly unknown[]) {
    if (typeof source !== "string") return source;
    const template =
      catalog && Object.prototype.hasOwnProperty.call(catalog, source)
        ? catalog[source] ?? source
        : source;
    if (params.length === 0) return template;
    return template.replace(/\{(\d+)\}/g, (token, index: string) =>
      Number(index) < params.length ? String(params[Number(index)] ?? "") : token,
    );
  }
  const language: "en" | "es" = catalog ? "es" : "en";
  return Object.assign(translate, { language });
}

// Stable function identities for React dependency lists.
export const englishCopy = translator();
export const spanishCopy = translator(spanish);
