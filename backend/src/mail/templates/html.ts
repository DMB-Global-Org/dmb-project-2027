import type { Locale } from '../../common/locales.js';

const FORMAT_LOCALE: Record<Locale, string> = {
  pl: 'pl-PL',
  de: 'de-DE',
  en: 'en-GB',
};

export function formatDeadline(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(FORMAT_LOCALE[locale], {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Warsaw',
  }).format(new Date(iso));
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
