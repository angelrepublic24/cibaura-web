"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SlidersHorizontal, X } from "lucide-react";

/** Wide layouts keep the sidebar. On phones the same controls open above the results. */
export function MarketplaceFilters({
  count,
  onOpen,
  children,
}: {
  count: number;
  onOpen?: () => void;
  children: (close: () => void, mobile: boolean) => ReactNode;
}) {
  const tr = useTranslate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    const wide = window.matchMedia("(min-width: 64rem)");
    function closeOnResize() {
      if (wide.matches) element?.close();
    }
    element?.showModal();
    wide.addEventListener("change", closeOnResize);
    return () => {
      wide.removeEventListener("change", closeOnResize);
    };
  }, [open]);
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          onOpen?.();
          setOpen(true);
        }}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-white lg:hidden"
      >
        <SlidersHorizontal className="size-4" />
        {tr("Filters")}
        {count > 0 && (
          <span className="rounded-full bg-cyan-300 px-2 text-xs leading-5 text-primary">
            {count}
          </span>
        )}
      </button>
      {open ? (
        <dialog
          ref={dialog}
          aria-label={tr("Filters")}
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
          className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-none w-full max-w-none overflow-hidden rounded-t-3xl border-0 bg-surface p-0 text-foreground shadow-2xl backdrop:bg-[#06112e]/45"
        >
          <div className="relative mx-auto max-h-[90dvh] w-full max-w-2xl overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] [&_input]:text-base [&_select]:text-base [&_select]:min-h-11 [&_input]:min-h-11">
            <div className="flex items-center justify-between gap-2 px-4 pt-3">
              <span className="flex items-center gap-2 text-lg font-bold">
                <SlidersHorizontal className="size-5 text-primary" />
                {tr("Filters")}
              </span>
              <button
                type="button"
                onClick={close}
                aria-label={tr("Close filters")}
                className="grid size-10 place-items-center rounded-full bg-muted text-primary"
              >
                <X className="size-5" />
              </button>
            </div>
            {children(close, true)}
          </div>
        </dialog>
      ) : (
        <div className="hidden lg:contents">{children(close, false)}</div>
      )}
    </>
  );
}
