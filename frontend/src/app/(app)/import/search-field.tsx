"use client";

import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";

/** The search box of a list, the same as above the Structure table. */
export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const t = useTranslations("accounts");
  return (
    <label className="flex w-full items-center gap-2 text-sm text-muted-foreground md:ml-auto md:w-fit">
      {t("search")}
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 text-foreground md:w-80 md:flex-none"
      />
    </label>
  );
}
