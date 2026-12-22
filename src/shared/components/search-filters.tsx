"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useId, useRef, useState } from "react";
import { Check, Search, SlidersHorizontal, X } from "lucide-react";
import {
  activeFields,
  filterDefaults,
  type FilterField,
  type FilterValues,
} from "@/shared/utils/search-filters";

type Props = {
  label: string;
  placeholder: string;
  search: string;
  onSearch: (text: string) => void;
  fields: FilterField[];
  filters: FilterValues;
  onApply: (filters: FilterValues) => void;
  title: string;
};

export function SearchFilters({
  label,
  placeholder,
  search,
  onSearch,
  fields,
  filters,
  onApply,
  title,
}: Props) {
  const tr = useTranslate();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [draft, setDraft] = useState<FilterValues>({});
  const active = activeFields(fields, filters);
  function open() {
    setDraft({ ...filterDefaults(fields), ...filters });
    dialog.current?.showModal();
  }
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 items-stretch gap-2 sm:gap-3">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            aria-label={tr(label)}
            ref={input}
            value={search}
            placeholder={tr(placeholder)}
            onChange={(e) => onSearch(e.target.value)}
            className="h-12 w-full min-w-0 rounded-2xl border border-border bg-surface pr-9 pl-11 text-base text-foreground shadow-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <button
              type="button"
              aria-label={tr("Clear search")}
              onClick={() => {
                onSearch("");
                input.current?.focus();
              }}
              className="absolute inset-y-0 right-0 grid w-10 cursor-pointer place-items-center text-muted-foreground hover:text-primary"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label={
            active.length ? tr("Filters, {0} active", active.length) : tr("Filters")
          }
          aria-haspopup="dialog"
          onClick={open}
          className="flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-primary px-3.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-hover sm:px-5"
        >
          <SlidersHorizontal aria-hidden className="size-[18px]" />
          <span className="max-[359px]:sr-only">{tr("Filters")}</span>
          {!!active.length && (
            <span className="grid size-5 place-items-center rounded-full bg-cyan-300 text-xs font-bold text-primary">
              {active.length}
            </span>
          )}
        </button>
      </div>
      {!!active.length && (
        <div className="flex flex-wrap items-center gap-2">
          {active.map((f) => {
            const value =
              f.options.find((o) => o.value === filters[f.key])?.label ??
              f.allLabel ??
              "All";
            return (
              <button
                type="button"
                key={f.key}
                aria-label={tr("Remove {0} filter", tr(f.label))}
                className="inline-flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-primary/10 bg-accent-soft px-3 text-xs font-semibold text-primary"
                onClick={() =>
                  onApply({ ...filters, [f.key]: f.defaultValue ?? "" })
                }
              >
                <span className="truncate">{f.preserveOptionLabels && filters[f.key] ? value : tr(value)}</span>
                <X className="size-3.5 shrink-0" />
              </button>
            );
          })}
          <button
            type="button"
            className="min-h-9 cursor-pointer px-1 text-xs font-semibold text-primary hover:underline"
            onClick={() => onApply(filterDefaults(fields))}
          >
            {tr("Clear filters")}
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        aria-labelledby={id}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-none w-full max-w-none overflow-hidden rounded-t-3xl border-0 bg-surface p-0 text-foreground shadow-2xl backdrop:bg-[#06112e]/45 sm:inset-0 sm:m-auto sm:max-w-lg sm:rounded-3xl"
      >
        <form
          className="flex max-h-[90dvh] flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            onApply(draft);
            dialog.current?.close();
          }}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
            <h2
              className="flex items-center gap-3 text-xl font-bold tracking-tight"
              id={id}
            >
              <SlidersHorizontal className="size-5 text-primary" />
              {tr(title)}
            </h2>
            <button
              type="button"
              aria-label={tr("Close filters")}
              onClick={() => dialog.current?.close()}
              className="grid size-10 cursor-pointer place-items-center rounded-full bg-muted text-primary"
            >
              <X className="size-5" />
            </button>
          </header>
          <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-6">
            {fields.map((f) => {
              const list = f.defaultValue
                ? [...f.options]
                : [{ value: "", label: f.allLabel ?? tr("All") }, ...f.options];
              const change = (value: string) =>
                setDraft((prev) => ({ ...prev, [f.key]: value }));
              return (
                <fieldset key={f.key} className="min-w-0">
                  <legend className="mb-2 text-sm font-bold">{tr(f.label)}</legend>
                  {list.length <= 5 ? (
                    <div className="flex flex-wrap gap-2">
                      {list.map((o) => (
                        <button
                          key={o.value}
                          type="button"
                          className="flex min-h-11 max-w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border px-4 text-sm font-medium hover:border-primary/50 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white"
                          aria-pressed={
                            (draft[f.key] ?? f.defaultValue ?? "") === o.value
                          }
                          onClick={() => change(o.value)}
                        >
                          {(draft[f.key] ?? f.defaultValue ?? "") ===
                            o.value && <Check className="size-3.5 shrink-0" />}
                          <span className="break-words">{f.preserveOptionLabels && o.value ? o.label : tr(o.label)}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <select
                      aria-label={tr(f.label)}
                      className="h-12 w-full rounded-xl border border-border bg-surface px-3 text-base sm:text-sm"
                      value={draft[f.key] ?? ""}
                      onChange={(e) => change(e.target.value)}
                    >
                      {list.map((o) => (
                        <option key={o.value} value={o.value}>
                          {f.preserveOptionLabels && o.value ? o.label : tr(o.label)}
                        </option>
                      ))}
                    </select>
                  )}
                </fieldset>
              );
            })}
          </div>
          <footer className="flex shrink-0 items-center justify-between gap-5 border-t border-border px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
            <button
              type="button"
              className="min-h-12 cursor-pointer text-sm font-semibold text-primary hover:underline"
              onClick={() => setDraft(filterDefaults(fields))}
            >
              {tr("Reset")}
            </button>
            <button
              type="submit"
              className="min-h-12 cursor-pointer rounded-xl bg-primary px-6 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              {tr("Apply filters")}
            </button>
          </footer>
        </form>
      </dialog>
    </div>
  );
}
