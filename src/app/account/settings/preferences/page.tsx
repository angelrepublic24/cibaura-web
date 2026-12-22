"use client";

import { useMenuPreferences } from "@/shared/hooks/menu-preferences";

export default function PreferencesPage() {
  const { es, code, save } = useMenuPreferences();
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">
        {es ? "Idioma y moneda" : "Language & currency"}
      </h1>
      <fieldset className="rounded-2xl border border-border bg-surface px-5 py-3">
        <legend className="px-1 font-bold">
          {es ? "Idioma del sitio" : "Website language"}
        </legend>
        {(["en", "es"] as const).map((lang) => (
          <label
            key={lang}
            className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-border last:border-0"
          >
            <input
              type="radio"
              className="size-4 accent-primary"
              name="menuLanguage"
              checked={es === (lang === "es")}
              onChange={() => save(lang, code ? "code" : "symbol")}
            />
            {lang === "es" ? "Español" : "English"}
          </label>
        ))}
      </fieldset>
      <fieldset className="rounded-2xl border border-border bg-surface px-5 py-3">
        <legend className="px-1 font-bold">
          {es
            ? "Formato del precio en los resultados"
            : "Search result price format"}
        </legend>
        {(["symbol", "code"] as const).map((style) => (
          <label
            key={style}
            className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-border last:border-0"
          >
            <input
              className="size-4 accent-primary"
              type="radio"
              name="moneyStyle"
              checked={code === (style === "code")}
              onChange={() => save(es ? "es" : "en", style)}
            />
            {style === "symbol" ? "US$52.00" : "USD 52.00"}
          </label>
        ))}
      </fieldset>
      <p className="text-sm text-muted-foreground">
        {es
          ? "Se guarda en este navegador. El precio y la moneda de cobro se mantienen."
          : "Saved in this browser. Your booking price and payment currency stay the same."}
      </p>
    </section>
  );
}
