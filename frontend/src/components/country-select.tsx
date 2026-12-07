"use client";

import { useLocale } from "next-intl";
import { useMemo, type ComponentProps } from "react";
import { NativeSelect } from "@/components/ui/native-select";

const DEFAULT_COUNTRY = "PL";

/**
 * Countries of a Partner number (decision 92). The API says which ISO codes
 * are allowed; names come from the browser in the interface language, so no
 * country names live in `messages/*.json`.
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
      .map((code) => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [countries, value, locale]);

  const initial =
    value ?? (countries.includes(DEFAULT_COUNTRY) ? DEFAULT_COUNTRY : countries[0]);

  return (
    <NativeSelect defaultValue={initial} {...props}>
      {options.map(({ code, name }) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </NativeSelect>
  );
}
