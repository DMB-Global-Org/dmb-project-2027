import type { Locale } from '../common/locales.js';

export interface InfoMessageFacts {
  firstName: string;
  partnerName: string;
  company: string;
  companyEmail: string;
}

/**
 * What the care Partner sends by hand to a person entered without an e-mail:
 * who keeps their data, why, and how to remove it (decision 137). In the
 * person's language, so it is built here like the e-mails, not in the UI.
 */
const MESSAGES: Record<Locale, (f: InfoMessageFacts) => string> = {
  pl: (f) =>
    [
      `Cześć ${f.firstName}! Tu ${f.partnerName}.`,
      `Twoje imię i dane kontaktowe są zapisane w dMb Global na potrzeby naszego kontaktu. Administratorem danych jest ${f.company}.`,
      `Jeśli chcesz je poprawić albo usunąć, napisz do mnie lub na adres ${f.companyEmail}.`,
    ].join('\n\n'),
  de: (f) =>
    [
      `Hallo ${f.firstName}! Hier ist ${f.partnerName}.`,
      `Dein Vorname und deine Kontaktdaten sind bei dMb Global gespeichert, damit ich mich bei dir melden kann. Verantwortlich für die Daten ist ${f.company}.`,
      `Wenn du sie berichtigen oder löschen möchtest, schreib mir oder an ${f.companyEmail}.`,
    ].join('\n\n'),
  en: (f) =>
    [
      `Hi ${f.firstName}! This is ${f.partnerName}.`,
      `Your first name and contact details are saved in dMb Global so that I can get in touch with you. The data controller is ${f.company}.`,
      `To correct or delete them, write to me or to ${f.companyEmail}.`,
    ].join('\n\n'),
};

export const infoMessage = (locale: Locale, facts: InfoMessageFacts): string =>
  MESSAGES[locale](facts);
