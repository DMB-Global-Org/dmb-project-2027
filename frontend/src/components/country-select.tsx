"use client";

import { useLocale } from "next-intl";
import { useMemo, type ComponentProps } from "react";
import { NativeSelect } from "@/components/ui/native-select";

const DEFAULT_COUNTRY = "PL";

/**
 * Countries of a Partner number (decisions 92 and 94). The API says which ISO
 * codes are allowed; each option reads "CODE - name", with the name from the
 * browser in the interface language (no country names in `messages/*.json`),
 * sorted by code so the order is the same in every language.
 */
export function CountrySelect({
  countries,
  value,
  ...props
}: Omit<ComponentProps<typeof NativeSelect>, "value" | "defaultValue" | "children"> & {
  countries: string[];
  /** The current country; kept as an option even if no longer allowed. */
  value?: string | null;
}) {
  const locale = useLocale();
  const options = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    const codes = value && !countries.includes(value) ? [value, ...countries] : countries;
    return codes
      .toSorted((a, b) => a.localeCompare(b))
      .map((code) => ({ code, label: `${code} - ${names.of(code) ?? code}` }));
  }, [countries, value, locale]);

  const initial =
    value ?? (countries.includes(DEFAULT_COUNTRY) ? DEFAULT_COUNTRY : countries[0]);

  return (
    <NativeSelect defaultValue={initial} {...props}>
      {options.map(({ code, label }) => (
        <option key={code} value={code}>
          {label}
        </option>
      ))}
    </NativeSelect>
  );
}
