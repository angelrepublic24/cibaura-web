"use client";

import { useMenuPreferences } from "@/shared/hooks/menu-preferences";
import { englishCopy, spanishCopy } from "./translate";

export function useTranslate() {
  return useMenuPreferences().es ? spanishCopy : englishCopy;
}
