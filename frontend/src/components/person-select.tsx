"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { searchMatcher } from "@/lib/search";

export interface PersonOption {
  id: string;
  label: string;
  email: string;
  depth: number;
}

/**
 * A list to pick a person from the structure, with a search box that narrows
 * it like the search of the other lists. The depth is shown only for the full
 * list: between search results it says nothing and only widens the entries.
 */
export function PersonSelect({
  options,
  value,
  onChange,
  indent = "– ",
  emptyOption = false,
  ...props
}: {
  options: PersonOption[];
  value: string;
  onChange: (id: string) => void;
  indent?: string;
  /** Offers "nobody" at the top of the full list. */
  emptyOption?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-invalid"?: true;
}) {
  const t = useTranslations("accounts");
  const [query, setQuery] = useState("");

  const filter = (text: string) => {
    const matches = searchMatcher(text);
    return matches ? options.filter((o) => matches([o.label, o.email])) : null;
  };
  const found = filter(query);
  // With no results the list keeps the current choice, so it does not change unseen.
  const shown = found?.length ? found : found ? options.filter((o) => o.id === value) : options;

  function search(text: string) {
    setQuery(text);
    const next = filter(text);
    // The chosen person must be one the narrowed list shows.
    if (next?.length && !next.some((o) => o.id === value)) onChange(next[0].id);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label className="flex w-full items-center gap-2 text-sm text-muted-foreground">
        {t("search")}
        <Input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          // Enter here must not submit the form the list belongs to.
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder={t("searchPlaceholder")}
          className="min-w-0 flex-1 text-foreground"
        />
      </label>
      <NativeSelect {...props} value={value} onChange={(e) => onChange(e.target.value)}>
        {emptyOption && (!found || !value) && <option value="">–</option>}
        {shown.map((o) => (
          <option key={o.id} value={o.id}>
            {found ? o.label : `${indent.repeat(o.depth)}${o.label}`}
          </option>
        ))}
      </NativeSelect>
      {found && (
        <p role="status" className="text-xs text-muted-foreground">
          {found.length ? t("searchFound", { count: found.length }) : t("searchEmpty")}
        </p>
      )}
    </div>
  );
}
