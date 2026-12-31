"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { setLocale } from "@/i18n/actions";

/**
 * A page opened from an e-mail takes the language of that e-mail, once: the
 * header's language switcher stays in charge afterwards.
 */
export function LanguageFromLink({ lang }: { lang: string | null }) {
  const locale = useLocale();
  const router = useRouter();

  useEffect(() => {
    if (lang && lang !== locale) void setLocale(lang).then(() => router.refresh());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
