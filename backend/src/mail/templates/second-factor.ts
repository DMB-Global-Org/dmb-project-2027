import type { Locale } from '../../common/locales.js';
import { escapeHtml } from './invitation.js';

export interface SecondFactorCodeMailPayload {
  /** The six digits. A secret: the outbox clears the payload after sending. */
  code: string;
  /** How long the code works, in minutes. */
  validMinutes: number;
}

export interface SecondFactorChangedMailPayload {
  change:
    | 'enabled'
    | 'disabled'
    | 'reset'
    // Passkeys (decision 126).
    | 'passkeyAdded'
    | 'passkeyRemoved'
    // Authenticator apps (decision 127).
    | 'totpAdded'
    | 'totpRemoved'
    | 'emailCodeOff'
    | 'emailCodeOn';
}

interface CodeTexts {
  subject: (code: string) => string;
  greeting: string;
  body: string;
  validFor: (minutes: number) => string;
  warning: string;
}

const CODE_TEXTS: Record<Locale, CodeTexts> = {
  pl: {
    subject: (code) => `Kod potwierdzający dMb Global: ${code}`,
    greeting: 'Dzień dobry,',
    body: 'Twój kod potwierdzający w aplikacji dMb Global Projekt 2027:',
    validFor: (minutes) => `Kod jest ważny ${minutes} minut.`,
    warning:
      'Nikomu nie podawaj kodu. Jeśli to nie Ty się logujesz, ktoś zna Twoje hasło: skontaktuj się z osobą z górnej linii.',
  },
  de: {
    subject: (code) => `Sicherheitscode dMb Global: ${code}`,
    greeting: 'Guten Tag,',
    body: 'Ihr Sicherheitscode für die Anwendung dMb Global Projekt 2027:',
    validFor: (minutes) => `Der Code ist ${minutes} Minuten gültig.`,
    warning:
      'Geben Sie den Code an niemanden weiter. Wenn Sie sich nicht gerade anmelden, kennt jemand Ihr Passwort: Wenden Sie sich an eine Person Ihrer oberen Linie.',
  },
  en: {
    subject: (code) => `dMb Global security code: ${code}`,
    greeting: 'Hello,',
    body: 'Your security code for the dMb Global Project 2027 application:',
    validFor: (minutes) => `The code works for ${minutes} minutes.`,
    warning:
      'Never share the code with anyone. If you are not signing in, somebody knows your password: contact a person in your upline.',
  },
};

export function renderSecondFactorCode(
  payload: SecondFactorCodeMailPayload,
  locale: Locale,
) {
  const t = CODE_TEXTS[locale];
  const spaced = `${payload.code.slice(0, 3)} ${payload.code.slice(3)}`;
  const validFor = t.validFor(payload.validMinutes);
  return {
    subject: t.subject(payload.code),
    text: [t.greeting, '', t.body, '', spaced, '', validFor, t.warning].join(
      '\n',
    ),
    html: [
      `<p>${t.greeting}</p>`,
      `<p>${escapeHtml(t.body)}</p>`,
      `<p style="font-size:28px;font-weight:bold;letter-spacing:4px">${escapeHtml(spaced)}</p>`,
      `<p>${escapeHtml(validFor)}<br>${escapeHtml(t.warning)}</p>`,
    ].join('\n'),
  };
}

type Change = SecondFactorChangedMailPayload['change'];

const CHANGED_TEXTS: Record<
  Locale,
  {
    greeting: string;
    warning: string;
    changes: Record<Change, { subject: string; body: string }>;
  }
> = {
  pl: {
    greeting: 'Dzień dobry,',
    warning:
      'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
    changes: {
      enabled: {
        subject: 'Weryfikacja dwuskładnikowa włączona',
        body: 'Na Twoim koncie w aplikacji dMb Global Projekt 2027 włączono weryfikację dwuskładnikową.',
      },
      disabled: {
        subject: 'Weryfikacja dwuskładnikowa wyłączona',
        body: 'Na Twoim koncie w aplikacji dMb Global Projekt 2027 wyłączono weryfikację dwuskładnikową.',
      },
      reset: {
        subject: 'Weryfikacja dwuskładnikowa zresetowana',
        body: 'Uprawniona osoba zresetowała weryfikację dwuskładnikową Twojego konta w aplikacji dMb Global Projekt 2027. Logujesz się teraz samym hasłem; włącz ją ponownie w profilu.',
      },
      totpAdded: {
        subject: 'Dodano aplikację uwierzytelniającą',
        body: 'Do Twojego konta w aplikacji dMb Global Projekt 2027 dodano aplikację uwierzytelniającą.',
      },
      totpRemoved: {
        subject: 'Usunięto aplikację uwierzytelniającą',
        body: 'Z Twojego konta w aplikacji dMb Global Projekt 2027 usunięto aplikację uwierzytelniającą.',
      },
      passkeyAdded: {
        subject: 'Dodano klucz dostępu',
        body: 'Do Twojego konta w aplikacji dMb Global Projekt 2027 dodano klucz dostępu.',
      },
      passkeyRemoved: {
        subject: 'Usunięto klucz dostępu',
        body: 'Z Twojego konta w aplikacji dMb Global Projekt 2027 usunięto klucz dostępu.',
      },
      emailCodeOff: {
        subject: 'Kod e-mail wyłączony',
        body: 'Na Twoim koncie w aplikacji dMb Global Projekt 2027 wyłączono kod e-mail. Drugim składnikiem jest klucz dostępu, aplikacja uwierzytelniająca albo kod zapasowy.',
      },
      emailCodeOn: {
        subject: 'Kod e-mail włączony',
        body: 'Na Twoim koncie w aplikacji dMb Global Projekt 2027 włączono z powrotem kod e-mail.',
      },
    },
  },
  de: {
    greeting: 'Guten Tag,',
    warning:
      'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
    changes: {
      enabled: {
        subject: 'Zwei-Faktor-Authentifizierung eingeschaltet',
        body: 'Für Ihr Konto in der Anwendung dMb Global Projekt 2027 wurde die Zwei-Faktor-Authentifizierung eingeschaltet.',
      },
      disabled: {
        subject: 'Zwei-Faktor-Authentifizierung ausgeschaltet',
        body: 'Für Ihr Konto in der Anwendung dMb Global Projekt 2027 wurde die Zwei-Faktor-Authentifizierung ausgeschaltet.',
      },
      reset: {
        subject: 'Zwei-Faktor-Authentifizierung zurückgesetzt',
        body: 'Eine berechtigte Person hat die Zwei-Faktor-Authentifizierung Ihres Kontos in der Anwendung dMb Global Projekt 2027 zurückgesetzt. Sie melden sich jetzt nur mit dem Passwort an; schalten Sie sie im Profil wieder ein.',
      },
      totpAdded: {
        subject: 'Authenticator-App hinzugefügt',
        body: 'Ihrem Konto in der Anwendung dMb Global Projekt 2027 wurde eine Authenticator-App hinzugefügt.',
      },
      totpRemoved: {
        subject: 'Authenticator-App entfernt',
        body: 'Von Ihrem Konto in der Anwendung dMb Global Projekt 2027 wurde eine Authenticator-App entfernt.',
      },
      passkeyAdded: {
        subject: 'Passkey hinzugefügt',
        body: 'Ihrem Konto in der Anwendung dMb Global Projekt 2027 wurde ein Passkey hinzugefügt.',
      },
      passkeyRemoved: {
        subject: 'Passkey entfernt',
        body: 'Von Ihrem Konto in der Anwendung dMb Global Projekt 2027 wurde ein Passkey entfernt.',
      },
      emailCodeOff: {
        subject: 'E-Mail-Code ausgeschaltet',
        body: 'Für Ihr Konto in der Anwendung dMb Global Projekt 2027 wurde der E-Mail-Code ausgeschaltet. Zweiter Faktor ist ein Passkey, eine Authenticator-App oder ein Wiederherstellungscode.',
      },
      emailCodeOn: {
        subject: 'E-Mail-Code eingeschaltet',
        body: 'Für Ihr Konto in der Anwendung dMb Global Projekt 2027 wurde der E-Mail-Code wieder eingeschaltet.',
      },
    },
  },
  en: {
    greeting: 'Hello,',
    warning: 'If this was not your decision, contact a person in your upline.',
    changes: {
      enabled: {
        subject: 'Two-factor authentication turned on',
        body: 'Two-factor authentication was turned on for your account in the dMb Global Project 2027 application.',
      },
      disabled: {
        subject: 'Two-factor authentication turned off',
        body: 'Two-factor authentication was turned off for your account in the dMb Global Project 2027 application.',
      },
      reset: {
        subject: 'Two-factor authentication reset',
        body: 'An authorized person reset the two-factor authentication of your account in the dMb Global Project 2027 application. You now sign in with the password only; turn it on again in your profile.',
      },
      totpAdded: {
        subject: 'Authenticator app added',
        body: 'An authenticator app was added to your account in the dMb Global Project 2027 application.',
      },
      totpRemoved: {
        subject: 'Authenticator app removed',
        body: 'An authenticator app was removed from your account in the dMb Global Project 2027 application.',
      },
      passkeyAdded: {
        subject: 'Passkey added',
        body: 'A passkey was added to your account in the dMb Global Project 2027 application.',
      },
      passkeyRemoved: {
        subject: 'Passkey removed',
        body: 'A passkey was removed from your account in the dMb Global Project 2027 application.',
      },
      emailCodeOff: {
        subject: 'E-mail code turned off',
        body: 'The e-mail code was turned off for your account in the dMb Global Project 2027 application. The second factor is a passkey, an authenticator app or a recovery code.',
      },
      emailCodeOn: {
        subject: 'E-mail code turned on',
        body: 'The e-mail code was turned on again for your account in the dMb Global Project 2027 application.',
      },
    },
  },
};

export function renderSecondFactorChanged(
  payload: SecondFactorChangedMailPayload,
  locale: Locale,
) {
  const t = CHANGED_TEXTS[locale];
  const { subject, body } = t.changes[payload.change];
  return {
    subject,
    text: [t.greeting, '', body, t.warning].join('\n'),
    html: [
      `<p>${t.greeting}</p>`,
      `<p>${escapeHtml(body)}<br>${escapeHtml(t.warning)}</p>`,
    ].join('\n'),
  };
}
