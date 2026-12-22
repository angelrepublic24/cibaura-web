"use client";

import { Globe2 } from "lucide-react";
import { useMenuPreferences } from "@/shared/hooks/menu-preferences";

export function LanguageSwitch() {
  const { es, code, save } = useMenuPreferences();
  const label = es ? "Cambiar a inglés" : "Switch to Spanish";
  return (
    <button
      type="button"
      onClick={() => save(es ? "en" : "es", code ? "code" : "symbol")}
      aria-label={label}
      title={label}
      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
    >
      <Globe2 className="size-4" aria-hidden />
      <span lang={es ? "en" : "es"}>{es ? "EN" : "ES"}</span>
    </button>
  );
}
