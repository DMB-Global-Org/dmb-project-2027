"use client";

import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from "libphonenumber-js";
import type { CountryCode } from "libphonenumber-js";
import * as Flags from "country-flag-icons/react/3x2";
import { useLocale } from "next-intl";
import { useMemo, useState, type ChangeEvent } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "cn";

const DEFAULT_COUNTRY: CountryCode = "PL";

function Flag({ country, className }: { country: string; className?: string }) {
  const Component = (Flags as Record<string, Flags.FlagComponent | undefined>)[country];
  return Component ? (
    <Component aria-hidden className={cn("h-3.5 w-5 shrink-0 rounded-[2px]", className)} />
  ) : (
    <span aria-hidden className={cn("inline-block h-3.5 w-5 shrink-0 rounded-[2px] bg-muted", className)} />
  );
}

/** Splits a stored number ("+48600100200") into a country and national digits. */
function split(value: string | null | undefined): { country: CountryCode; national: string } {
  const raw = (value ?? "").trim();
  if (!raw) return { country: DEFAULT_COUNTRY, national: "" };
  if (raw.startsWith("+")) {
    const parsed = parsePhoneNumberFromString(raw);
    if (parsed?.country) return { country: parsed.country, national: parsed.nationalNumber };
    if (parsed) {
      const code = getCountries().find((c) => getCountryCallingCode(c) === parsed.countryCallingCode);
      if (code) return { country: code, national: parsed.nationalNumber };
    }
  }
  // Without a prefix the number is taken as a national one of the default country.
  return { country: DEFAULT_COUNTRY, national: raw.replace(/\D/g, "") };
}

/**
 * A phone number with a list of country prefixes (flag, name, "+48") and the
 * national number. Submits one value, `+<prefix><digits>` (empty when there is
 * no number), under `name`, so forms read it like a plain text field.
 */
export function PhoneInput({
  id,
  name,
  defaultValue,
  placeholder,
  disabled,
  "aria-invalid": invalid,
}: {
  id: string;
  name: string;
  defaultValue?: string | null;
  placeholder?: string;
  disabled?: boolean;
  "aria-invalid"?: true;
}) {
  const locale = useLocale();
  const initial = useMemo(() => split(defaultValue), [defaultValue]);
  const [country, setCountry] = useState<CountryCode>(initial.country);
  const [national, setNational] = useState(initial.national);

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    return getCountries()
      .map((code) => ({
        code,
        name: names.of(code) ?? code,
        dial: `+${getCountryCallingCode(code)}`,
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name, locale));
  }, [locale]);
  const byCode = useMemo(() => new Map(countries.map((c) => [c.code, c])), [countries]);

  function type(event: ChangeEvent<HTMLInputElement>) {
    const text = event.target.value;
    // A whole number pasted with its prefix picks the country as well.
    if (text.trim().startsWith("+")) {
      const next = split(text);
      setCountry(next.country);
      setNational(next.national);
      return;
    }
    setNational(text.replace(/\D/g, ""));
  }

  const dial = byCode.get(country)?.dial ?? "";
  const value = national ? `${dial}${national}` : "";

  return (
    <div className="flex gap-2">
      <Select
        value={country}
        onValueChange={(next) => next && setCountry(next as CountryCode)}
        disabled={disabled}
      >
        <SelectTrigger aria-label={dial} className="shrink-0" aria-invalid={invalid}>
          <SelectValue>
            {(code: CountryCode) => (
              <>
                <Flag country={code} />
                <span>{byCode.get(code)?.dial}</span>
              </>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} align="start" className="w-72">
          {countries.map((c) => (
            <SelectItem key={c.code} value={c.code}>
              <Flag country={c.code} />
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="text-muted-foreground">{c.dial}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={placeholder}
        value={national}
        onChange={type}
        disabled={disabled}
        aria-invalid={invalid}
      />
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
