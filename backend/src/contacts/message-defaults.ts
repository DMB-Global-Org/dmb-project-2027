import type { Locale } from '../common/locales.js';
import type { MessageContent, MessageKind } from '../db/schema/index.js';

export const PLACEHOLDERS: Record<MessageKind, readonly string[]> = {
  CONFIRMATION: ['firstName', 'partnerName', 'company', 'companyEmail', 'link'],
  INFO: ['firstName', 'partnerName', 'company', 'companyEmail'],
};

/** Cannot be removed: who keeps the data, how to reach them, and the link. */
export const REQUIRED_PLACEHOLDERS: Record<MessageKind, readonly string[]> = {
  CONFIRMATION: ['company', 'companyEmail', 'link'],
  INFO: ['company', 'companyEmail'],
};

/** Draft wording, used until the SuperAdministrator saves their own. */
export const DEFAULT_MESSAGES: Record<
  MessageKind,
  Record<Locale, MessageContent>
> = {
  CONFIRMATION: {
    pl: {
      subject: 'Dziękujemy! Potwierdź swój adres e-mail',
      body: [
        'Cześć {firstName},',
        'dziękujemy za pozostawienie danych. Twoim opiekunem w dMb Global jest {partnerName}.',
        'Potwierdź swój adres e-mail, otwierając ten link:\n{link}',
        'Administratorem Twoich danych jest {company}. Używamy ich do kontaktu z Tobą, zgodnie z udzielonymi zgodami. Twój opiekun w ramach dMb Global może się w przyszłości zmienić.',
        'Aby poprawić lub usunąć dane albo wycofać zgodę, napisz na adres {companyEmail}. Jeśli te dane nie pochodzą od Ciebie, zignoruj tę wiadomość.',
      ].join('\n\n'),
    },
    de: {
      subject: 'Vielen Dank! Bitte bestätige deine E-Mail-Adresse',
      body: [
        'Hallo {firstName},',
        'vielen Dank für deine Angaben. Dich betreut bei dMb Global {partnerName}.',
        'Bitte bestätige deine E-Mail-Adresse über diesen Link:\n{link}',
        'Verantwortlich für deine Daten ist {company}. Wir nutzen sie, um mit dir in Kontakt zu bleiben, im Rahmen deiner Einwilligungen. Deine Betreuung innerhalb von dMb Global kann sich später ändern.',
        'Um Daten zu berichtigen oder zu löschen oder eine Einwilligung zu widerrufen, schreibe an {companyEmail}. Wenn du diese Angaben nicht gemacht hast, ignoriere diese Nachricht.',
      ].join('\n\n'),
    },
    en: {
      subject: 'Thank you! Please confirm your e-mail address',
      body: [
        'Hi {firstName},',
        'thank you for leaving your details. {partnerName} looks after you at dMb Global.',
        'Please confirm your e-mail address by opening this link:\n{link}',
        'The data controller is {company}. We use your data to stay in touch with you, within the consents you gave. The person looking after you within dMb Global may change in the future.',
        'To correct or delete your data or withdraw a consent, write to {companyEmail}. If you did not leave these details, ignore this message.',
      ].join('\n\n'),
    },
  },
  INFO: {
    pl: {
      subject: 'Twoje dane w dMb Global',
      body: [
        'Cześć {firstName},',
        'Twoje imię i adres e-mail są zapisane w dMb Global na potrzeby kontaktu, który prowadzi z Tobą {partnerName}. Nie używamy ich do marketingu.',
        'Administratorem danych jest {company}. Twój opiekun w ramach dMb Global może się w przyszłości zmienić.',
        'Jeśli chcesz poprawić albo usunąć swoje dane, napisz na adres {companyEmail}.',
      ].join('\n\n'),
    },
    de: {
      subject: 'Deine Daten bei dMb Global',
      body: [
        'Hallo {firstName},',
        '{partnerName} hat deinen Vornamen und deine E-Mail-Adresse bei dMb Global gespeichert, um mit dir in Kontakt zu bleiben. Wir nutzen sie nicht für Werbung.',
        'Verantwortlich für die Daten ist {company}. Deine Betreuung innerhalb von dMb Global kann sich später ändern.',
        'Wenn du deine Daten berichtigen oder löschen möchtest, schreibe an {companyEmail}.',
      ].join('\n\n'),
    },
    en: {
      subject: 'Your details at dMb Global',
      body: [
        'Hi {firstName},',
        '{partnerName} has saved your first name and e-mail address in dMb Global to stay in touch with you. We do not use them for marketing.',
        'The data controller is {company}. The person looking after you within dMb Global may change in the future.',
        'To correct or delete your data, write to {companyEmail}.',
      ].join('\n\n'),
    },
  },
};
