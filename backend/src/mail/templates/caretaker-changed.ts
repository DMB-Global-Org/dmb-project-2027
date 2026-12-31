import type { Locale } from '../../common/locales.js';
import { escapeHtml } from './invitation.js';

/** Names nobody: who it is about is in the application (decision 149). */
export interface CaretakerChangedMailPayload {
  variant: 'newCaretaker' | 'previousCaretaker';
  url: string;
}

const TEXTS: Record<
  Locale,
  {
    subject: string;
    greeting: string;
    newCaretaker: string;
    previousCaretaker: string;
  }
> = {
  pl: {
    subject: 'Zmiana opiekuna kontaktu w dMb Global Projekt 2027',
    greeting: 'Dzień dobry,',
    newCaretaker:
      'Na Twojej liście w aplikacji dMb Global Projekt 2027 jest nowy kontakt.',
    previousCaretaker:
      'Jeden z Twoich kontaktów w aplikacji dMb Global Projekt 2027 ma teraz innego opiekuna.',
  },
  de: {
    subject: 'Betreuerwechsel bei einem Kontakt in dMb Global Projekt 2027',
    greeting: 'Guten Tag,',
    newCaretaker:
      'Auf Ihrer Liste in der Anwendung dMb Global Projekt 2027 steht ein neuer Kontakt.',
    previousCaretaker:
      'Einer Ihrer Kontakte in der Anwendung dMb Global Projekt 2027 hat jetzt eine andere Betreuung.',
  },
  en: {
    subject: 'Change of care Partner for a contact in dMb Global Project 2027',
    greeting: 'Hello,',
    newCaretaker:
      'There is a new contact on your list in the dMb Global Project 2027 application.',
    previousCaretaker:
      'One of your contacts in the dMb Global Project 2027 application now has another care Partner.',
  },
};

export function renderCaretakerChanged(
  { variant, url }: CaretakerChangedMailPayload,
  locale: Locale,
) {
  const t = TEXTS[locale];
  const body = t[variant];
  const link = escapeHtml(url);
  return {
    subject: t.subject,
    text: [t.greeting, '', body, '', url].join('\n'),
    html: [
      `<p>${t.greeting}</p>`,
      `<p>${escapeHtml(body)}</p>`,
      `<p><a href="${link}">${link}</a></p>`,
    ].join('\n'),
  };
}
