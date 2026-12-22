"use client";

import { useTranslate } from "./use-translate";

/** Static product copy embedded in a server component. */
export function Localized({ text }: { text: string }) {
  const tr = useTranslate();
  return <>{tr(text)}</>;
}
