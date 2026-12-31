import type { Locale } from '../common/locales.js';
import type { MessageContent, MessageKind } from '../db/schema/index.js';

const COMMON = ['firstName', 'partnerName', 'company', 'companyEmail'];

export const PLACEHOLDERS: Record<MessageKind, readonly string[]> = {
  CONFIRMATION: [...COMMON, 'link', 'myData'],
  INFO: [...COMMON, 'link', 'myData'],
  ACCESS: [...COMMON, 'link'],
  CARETAKER_CHANGE: [...COMMON, 'link', 'myData'],
  CARETAKER_CHANGED: [...COMMON, 'myData'],
};

/**
 * Cannot be removed: who keeps the data, how to reach them, the link, and
 * where to change or delete one's data.
 */
export const REQUIRED_PLACEHOLDERS: Record<MessageKind, readonly string[]> = {
  CONFIRMATION: ['company', 'companyEmail', 'link', 'myData'],
  INFO: ['company', 'companyEmail', 'link', 'myData'],
  ACCESS: ['company', 'companyEmail', 'link'],
  CARETAKER_CHANGE: ['company', 'companyEmail', 'link', 'myData'],
  CARETAKER_CHANGED: ['company', 'companyEmail', 'myData'],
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
        'Dane i zgody możesz zmienić albo usunąć tutaj:\n{myData}',
        'Możesz też napisać na adres {companyEmail}. Jeśli te dane nie pochodzą od Ciebie, zignoruj tę wiadomość.',
      ].join('\n\n'),
    },
    de: {
      subject: 'Vielen Dank! Bitte bestätige deine E-Mail-Adresse',
      body: [
        'Hallo {firstName},',
        'vielen Dank für deine Angaben. Dich betreut bei dMb Global {partnerName}.',
        'Bitte bestätige deine E-Mail-Adresse über diesen Link:\n{link}',
        'Verantwortlich für deine Daten ist {company}. Wir nutzen sie, um mit dir in Kontakt zu bleiben, im Rahmen deiner Einwilligungen. Deine Betreuung innerhalb von dMb Global kann sich später ändern.',
        'Daten und Einwilligungen kannst du hier ändern oder löschen:\n{myData}',
        'Du kannst auch an {companyEmail} schreiben. Wenn du diese Angaben nicht gemacht hast, ignoriere diese Nachricht.',
      ].join('\n\n'),
    },
    en: {
      subject: 'Thank you! Please confirm your e-mail address',
      body: [
        'Hi {firstName},',
        'thank you for leaving your details. {partnerName} looks after you at dMb Global.',
        'Please confirm your e-mail address by opening this link:\n{link}',
        'The data controller is {company}. We use your data to stay in touch with you, within the consents you gave. The person looking after you within dMb Global may change in the future.',
        'You can change or delete your data and consents here:\n{myData}',
        'You can also write to {companyEmail}. If you did not leave these details, ignore this message.',
      ].join('\n\n'),
    },
  },
  INFO: {
    pl: {
      subject: 'Twoje dane w dMb Global',
      body: [
        'Cześć {firstName},',
        'Twoje imię i adres e-mail są zapisane w dMb Global na potrzeby kontaktu, który prowadzi z Tobą {partnerName}. Nie używamy ich do marketingu.',
        'Potwierdź swój adres e-mail, otwierając ten link:\n{link}',
        'Bez potwierdzenia usuniemy Twoje dane po 30 dniach.',
        'Administratorem danych jest {company}. Twój opiekun w ramach dMb Global może się w przyszłości zmienić.',
        'Swoje dane możesz poprawić albo usunąć tutaj:\n{myData}',
        'Możesz też napisać na adres {companyEmail}.',
      ].join('\n\n'),
    },
    de: {
      subject: 'Deine Daten bei dMb Global',
      body: [
        'Hallo {firstName},',
        '{partnerName} hat deinen Vornamen und deine E-Mail-Adresse bei dMb Global gespeichert, um mit dir in Kontakt zu bleiben. Wir nutzen sie nicht für Werbung.',
        'Bitte bestätige deine E-Mail-Adresse über diesen Link:\n{link}',
        'Ohne Bestätigung löschen wir deine Daten nach 30 Tagen.',
        'Verantwortlich für die Daten ist {company}. Deine Betreuung innerhalb von dMb Global kann sich später ändern.',
        'Deine Daten kannst du hier berichtigen oder löschen:\n{myData}',
        'Du kannst auch an {companyEmail} schreiben.',
      ].join('\n\n'),
    },
    en: {
      subject: 'Your details at dMb Global',
      body: [
        'Hi {firstName},',
        '{partnerName} has saved your first name and e-mail address in dMb Global to stay in touch with you. We do not use them for marketing.',
        'Please confirm your e-mail address by opening this link:\n{link}',
        'Without confirmation we delete your data after 30 days.',
        'The data controller is {company}. The person looking after you within dMb Global may change in the future.',
        'You can correct or delete your data here:\n{myData}',
        'You can also write to {companyEmail}.',
      ].join('\n\n'),
    },
  },
  ACCESS: {
    pl: {
      subject: 'Twój link do danych w dMb Global',
      body: [
        'Cześć {firstName},',
        'otwórz ten link, aby zobaczyć i zmienić swoje dane:\n{link}',
        'Link działa przez godzinę. Otwierając go, potwierdzasz ten adres e-mail. Jeśli nie prosisz o ten link, zignoruj tę wiadomość.',
        'Administratorem danych jest {company}, adres: {companyEmail}.',
      ].join('\n\n'),
    },
    de: {
      subject: 'Dein Link zu deinen Daten bei dMb Global',
      body: [
        'Hallo {firstName},',
        'über diesen Link kannst du deine Daten ansehen und ändern:\n{link}',
        'Der Link ist eine Stunde gültig. Mit dem Öffnen bestätigst du diese E-Mail-Adresse. Wenn du ihn nicht angefordert hast, ignoriere diese Nachricht.',
        'Verantwortlich für die Daten ist {company}, Adresse: {companyEmail}.',
      ].join('\n\n'),
    },
    en: {
      subject: 'Your link to your data at dMb Global',
      body: [
        'Hi {firstName},',
        'open this link to see and change your data:\n{link}',
        'The link works for one hour. By opening it you confirm this e-mail address. If you did not ask for it, ignore this message.',
        'The data controller is {company}, address: {companyEmail}.',
      ].join('\n\n'),
    },
  },
  CARETAKER_CHANGE: {
    pl: {
      subject: 'Czy zmieniasz opiekuna w dMb Global?',
      body: [
        'Cześć {firstName},',
        'wypełniono formularz, z którego wynika, że chcesz teraz współpracować z {partnerName}.',
        'Jeśli tak, potwierdź zmianę, otwierając ten link:\n{link}',
        'Link działa przez 30 dni. Bez potwierdzenia nic się nie zmieni. Jeśli to nie Ty, zignoruj tę wiadomość.',
        'Administratorem Twoich danych jest {company}.',
        'Dane i zgody możesz zmienić albo usunąć tutaj:\n{myData}',
        'Możesz też napisać na adres {companyEmail}.',
      ].join('\n\n'),
    },
    de: {
      subject: 'Möchtest du deine Betreuung bei dMb Global wechseln?',
      body: [
        'Hallo {firstName},',
        'ein ausgefülltes Formular besagt, dass du jetzt mit {partnerName} zusammenarbeiten möchtest.',
        'Wenn das stimmt, bestätige den Wechsel über diesen Link:\n{link}',
        'Der Link ist 30 Tage gültig. Ohne Bestätigung ändert sich nichts. Wenn du das nicht warst, ignoriere diese Nachricht.',
        'Verantwortlich für deine Daten ist {company}.',
        'Daten und Einwilligungen kannst du hier ändern oder löschen:\n{myData}',
        'Du kannst auch an {companyEmail} schreiben.',
      ].join('\n\n'),
    },
    en: {
      subject: 'Are you changing who looks after you at dMb Global?',
      body: [
        'Hi {firstName},',
        'a form was filled in saying that you now want to work with {partnerName}.',
        'If so, confirm the change by opening this link:\n{link}',
        'The link works for 30 days. Without confirmation nothing changes. If this was not you, ignore this message.',
        'The data controller is {company}.',
        'You can change or delete your data and consents here:\n{myData}',
        'You can also write to {companyEmail}.',
      ].join('\n\n'),
    },
  },
  CARETAKER_CHANGED: {
    pl: {
      subject: 'Masz nowego opiekuna w dMb Global',
      body: [
        'Cześć {firstName},',
        'od teraz Twoim opiekunem w dMb Global jest {partnerName}.',
        'Administratorem Twoich danych jest {company}.',
        'Dane i zgody możesz zmienić albo usunąć tutaj:\n{myData}',
        'Możesz też napisać na adres {companyEmail}.',
      ].join('\n\n'),
    },
    de: {
      subject: 'Du hast eine neue Betreuung bei dMb Global',
      body: [
        'Hallo {firstName},',
        'ab jetzt betreut dich bei dMb Global {partnerName}.',
        'Verantwortlich für deine Daten ist {company}.',
        'Daten und Einwilligungen kannst du hier ändern oder löschen:\n{myData}',
        'Du kannst auch an {companyEmail} schreiben.',
      ].join('\n\n'),
    },
    en: {
      subject: 'You have a new care Partner at dMb Global',
      body: [
        'Hi {firstName},',
        '{partnerName} looks after you at dMb Global from now on.',
        'The data controller is {company}.',
        'You can change or delete your data and consents here:\n{myData}',
        'You can also write to {companyEmail}.',
      ].join('\n\n'),
    },
  },
};
