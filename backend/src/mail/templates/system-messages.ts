import type { Locale } from '../../common/locales.js';
import type { SystemMessageKind } from '../../db/schema/contacts.js';

export interface SystemMessage {
  placeholders: readonly string[];
  /** Cannot be removed from the body. */
  required: readonly string[];
  /** Added under the body by the application; not editable. */
  warning?: Record<Locale, string>;
  /** The built-in wording. */
  content: Record<Locale, { subject: string; body: string }>;
}

export const SYSTEM_MESSAGES: Record<SystemMessageKind, SystemMessage> = {
  INVITATION_PARTNER: {
    placeholders: ['link', 'validUntil', 'name'],
    required: ['link'],
    content: {
      pl: {
        subject: 'Zaproszenie do dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\nzapraszamy Cię do założenia konta w aplikacji dMb Global Projekt 2027.\nZaprasza Cię: {name}.\n\nZałóż konto: {link}\n\nLink jest ważny do {validUntil}.\nJeśli to zaproszenie nie jest dla Ciebie, zignoruj tę wiadomość.',
      },
      de: {
        subject: 'Einladung zu dMb Global Projekt 2027',
        body: 'Guten Tag,\n\nwir laden Sie ein, in der Anwendung dMb Global Projekt 2027 ein Konto anzulegen.\nEingeladen von: {name}.\n\nKonto anlegen: {link}\n\nDer Link ist gültig bis {validUntil}.\nWenn diese Einladung nicht für Sie bestimmt ist, ignorieren Sie diese Nachricht.',
      },
      en: {
        subject: 'Invitation to dMb Global Project 2027',
        body: 'Hello,\n\nyou are invited to create an account in the dMb Global Project 2027 application.\nInvited by: {name}.\n\nCreate account: {link}\n\nThe link is valid until {validUntil}.\nIf this invitation is not meant for you, please ignore this message.',
      },
    },
  },
  INVITATION_PLATINUM: {
    placeholders: ['link', 'validUntil', 'name'],
    required: ['link'],
    content: {
      pl: {
        subject: 'Zaproszenie do dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\nzapraszamy Cię do założenia konta Platyny w aplikacji dMb Global Projekt 2027.\nZaprasza Cię: {name}.\n\nZałóż konto: {link}\n\nLink jest ważny do {validUntil}.\nJeśli to zaproszenie nie jest dla Ciebie, zignoruj tę wiadomość.',
      },
      de: {
        subject: 'Einladung zu dMb Global Projekt 2027',
        body: 'Guten Tag,\n\nwir laden Sie ein, in der Anwendung dMb Global Projekt 2027 ein Platinum-Konto anzulegen.\nEingeladen von: {name}.\n\nKonto anlegen: {link}\n\nDer Link ist gültig bis {validUntil}.\nWenn diese Einladung nicht für Sie bestimmt ist, ignorieren Sie diese Nachricht.',
      },
      en: {
        subject: 'Invitation to dMb Global Project 2027',
        body: 'Hello,\n\nyou are invited to create a Platinum account in the dMb Global Project 2027 application.\nInvited by: {name}.\n\nCreate account: {link}\n\nThe link is valid until {validUntil}.\nIf this invitation is not meant for you, please ignore this message.',
      },
    },
  },
  ACCOUNT_SETUP: {
    placeholders: ['link', 'validUntil', 'name'],
    required: ['link'],
    content: {
      pl: {
        subject: 'Twoje konto w dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\nw aplikacji dMb Global Projekt 2027 założyliśmy Twoje konto na podstawie Twojej struktury w Amway.\nLink wysyła: {name}.\nUstaw hasło, a potem uzupełnij profil i zaakceptuj zgody. Po tym Twoje konto zostanie aktywowane.\n\nUstaw hasło: {link}\n\nLink jest ważny do {validUntil}.\nJeśli nie chcesz korzystać z aplikacji, zignoruj tę wiadomość; konto pozostanie nieaktywne.',
      },
      de: {
        subject: 'Ihr Konto bei dMb Global Projekt 2027',
        body: 'Guten Tag,\n\nin der Anwendung dMb Global Projekt 2027 haben wir Ihr Konto anhand Ihrer Struktur bei Amway angelegt.\nDer Link kommt von: {name}.\nLegen Sie ein Passwort fest, vervollständigen Sie dann das Profil und akzeptieren Sie die Einwilligungen. Danach wird Ihr Konto aktiviert.\n\nPasswort festlegen: {link}\n\nDer Link ist gültig bis {validUntil}.\nWenn Sie die Anwendung nicht nutzen möchten, ignorieren Sie diese Nachricht; das Konto bleibt inaktiv.',
      },
      en: {
        subject: 'Your account in dMb Global Project 2027',
        body: 'Hello,\n\nwe have created your account in the dMb Global Project 2027 application based on your Amway structure.\nLink sent by: {name}.\nSet a password, then complete your profile and accept the consents. After that your account will be activated.\n\nSet password: {link}\n\nThe link is valid until {validUntil}.\nIf you do not want to use the application, please ignore this message; the account stays inactive.',
      },
    },
  },
  PASSWORD_RESET: {
    placeholders: ['link', 'minutes'],
    required: ['link'],
    warning: {
      pl: 'Jeśli to nie Ty, zignoruj tę wiadomość: hasło się nie zmieni. Nikomu nie przekazuj tego linku.',
      de: 'Wenn das nicht von Ihnen kam, ignorieren Sie diese Nachricht: Das Passwort bleibt unverändert. Geben Sie den Link an niemanden weiter.',
      en: 'If this was not you, ignore this message: your password stays as it is. Never pass the link on.',
    },
    content: {
      pl: {
        subject: 'Ustawienie nowego hasła w dMb Global',
        body: 'Dzień dobry,\n\nOtrzymaliśmy prośbę o nowe hasło do Twojego konta w aplikacji dMb Global Projekt 2027.\n\nUstaw nowe hasło: {link}\n\nLink jest ważny {minutes} minut i działa tylko raz.',
      },
      de: {
        subject: 'Neues Passwort für dMb Global festlegen',
        body: 'Guten Tag,\n\nWir haben eine Anfrage nach einem neuen Passwort für Ihr Konto in der Anwendung dMb Global Projekt 2027 erhalten.\n\nNeues Passwort festlegen: {link}\n\nDer Link ist {minutes} Minuten gültig und funktioniert nur einmal.',
      },
      en: {
        subject: 'Set a new password for dMb Global',
        body: 'Hello,\n\nWe received a request for a new password for your account in the dMb Global Project 2027 application.\n\nSet a new password: {link}\n\nThe link works for {minutes} minutes, once.',
      },
    },
  },
  PASSWORD_CHANGED: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja zmiana, ustaw od razu nowe hasło przez „Nie pamiętam hasła” i skontaktuj się z osobą z górnej linii.',
      de: 'Wenn Sie das nicht waren, legen Sie sofort über „Passwort vergessen“ ein neues Passwort fest und wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not you, set a new password at once with “I forgot my password” and contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Hasło w dMb Global zostało zmienione',
        body: 'Dzień dobry,\n\nHasło do Twojego konta w aplikacji dMb Global Projekt 2027 zostało zmienione. Wszystkie urządzenia zostały wylogowane.',
      },
      de: {
        subject: 'Ihr Passwort für dMb Global wurde geändert',
        body: 'Guten Tag,\n\nDas Passwort Ihres Kontos in der Anwendung dMb Global Projekt 2027 wurde geändert. Alle Geräte wurden abgemeldet.',
      },
      en: {
        subject: 'Your dMb Global password was changed',
        body: 'Hello,\n\nThe password of your account in the dMb Global Project 2027 application was changed. All devices were signed out.',
      },
    },
  },
  EMAIL_VERIFICATION: {
    placeholders: ['code', 'minutes'],
    required: ['code'],
    warning: {
      pl: 'Jeśli prośba o kod nie pochodzi od Ciebie, zignoruj tę wiadomość. Nikomu nie podawaj kodu.',
      de: 'Wenn Sie den Code nicht angefordert haben, ignorieren Sie diese Nachricht. Geben Sie den Code an niemanden weiter.',
      en: 'If you did not ask for this code, please ignore this message. Never share the code with anyone.',
    },
    content: {
      pl: {
        subject: 'Kod weryfikacyjny dMb Global: {code}',
        body: 'Dzień dobry,\n\nTwój kod weryfikacyjny adresu e-mail w aplikacji dMb Global Projekt 2027:\n\n{code}\n\nOdbierz kod i wpisz go w aplikacji w ciągu {minutes} minut.',
      },
      de: {
        subject: 'Bestätigungscode dMb Global: {code}',
        body: 'Guten Tag,\n\nIhr Bestätigungscode für die E-Mail-Adresse in der Anwendung dMb Global Projekt 2027:\n\n{code}\n\nRufen Sie den Code ab und geben Sie ihn innerhalb von {minutes} Minuten in der Anwendung ein.',
      },
      en: {
        subject: 'dMb Global verification code: {code}',
        body: 'Hello,\n\nYour e-mail verification code for the dMb Global Project 2027 application:\n\n{code}\n\nGet the code and enter it in the application within {minutes} minutes.',
      },
    },
  },
  SECOND_FACTOR_CODE: {
    placeholders: ['code', 'minutes'],
    required: ['code'],
    warning: {
      pl: 'Nikomu nie podawaj kodu. Jeśli to nie Ty się logujesz, ktoś zna Twoje hasło: skontaktuj się z osobą z górnej linii.',
      de: 'Geben Sie den Code an niemanden weiter. Wenn Sie sich nicht gerade anmelden, kennt jemand Ihr Passwort: Wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'Never share the code with anyone. If you are not signing in, somebody knows your password: contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Kod potwierdzający dMb Global: {code}',
        body: 'Dzień dobry,\n\nTwój kod potwierdzający w aplikacji dMb Global Projekt 2027:\n\n{code}\n\nKod jest ważny {minutes} minut.',
      },
      de: {
        subject: 'Sicherheitscode dMb Global: {code}',
        body: 'Guten Tag,\n\nIhr Sicherheitscode für die Anwendung dMb Global Projekt 2027:\n\n{code}\n\nDer Code ist {minutes} Minuten gültig.',
      },
      en: {
        subject: 'dMb Global security code: {code}',
        body: 'Hello,\n\nYour security code for the dMb Global Project 2027 application:\n\n{code}\n\nThe code works for {minutes} minutes.',
      },
    },
  },
  SECOND_FACTOR_ENABLED: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Weryfikacja dwuskładnikowa włączona',
        body: 'Dzień dobry,\n\nNa Twoim koncie w aplikacji dMb Global Projekt 2027 włączono weryfikację dwuskładnikową.',
      },
      de: {
        subject: 'Zwei-Faktor-Authentifizierung eingeschaltet',
        body: 'Guten Tag,\n\nFür Ihr Konto in der Anwendung dMb Global Projekt 2027 wurde die Zwei-Faktor-Authentifizierung eingeschaltet.',
      },
      en: {
        subject: 'Two-factor authentication turned on',
        body: 'Hello,\n\nTwo-factor authentication was turned on for your account in the dMb Global Project 2027 application.',
      },
    },
  },
  SECOND_FACTOR_DISABLED: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Weryfikacja dwuskładnikowa wyłączona',
        body: 'Dzień dobry,\n\nNa Twoim koncie w aplikacji dMb Global Projekt 2027 wyłączono weryfikację dwuskładnikową.',
      },
      de: {
        subject: 'Zwei-Faktor-Authentifizierung ausgeschaltet',
        body: 'Guten Tag,\n\nFür Ihr Konto in der Anwendung dMb Global Projekt 2027 wurde die Zwei-Faktor-Authentifizierung ausgeschaltet.',
      },
      en: {
        subject: 'Two-factor authentication turned off',
        body: 'Hello,\n\nTwo-factor authentication was turned off for your account in the dMb Global Project 2027 application.',
      },
    },
  },
  SECOND_FACTOR_RESET: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Weryfikacja dwuskładnikowa zresetowana',
        body: 'Dzień dobry,\n\nUprawniona osoba zresetowała weryfikację dwuskładnikową Twojego konta w aplikacji dMb Global Projekt 2027. Logujesz się teraz samym hasłem; włącz ją ponownie w profilu.',
      },
      de: {
        subject: 'Zwei-Faktor-Authentifizierung zurückgesetzt',
        body: 'Guten Tag,\n\nEine berechtigte Person hat die Zwei-Faktor-Authentifizierung Ihres Kontos in der Anwendung dMb Global Projekt 2027 zurückgesetzt. Sie melden sich jetzt nur mit dem Passwort an; schalten Sie sie im Profil wieder ein.',
      },
      en: {
        subject: 'Two-factor authentication reset',
        body: 'Hello,\n\nAn authorized person reset the two-factor authentication of your account in the dMb Global Project 2027 application. You now sign in with the password only; turn it on again in your profile.',
      },
    },
  },
  SECOND_FACTOR_TOTP_ADDED: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Dodano aplikację uwierzytelniającą',
        body: 'Dzień dobry,\n\nDo Twojego konta w aplikacji dMb Global Projekt 2027 dodano aplikację uwierzytelniającą.',
      },
      de: {
        subject: 'Authenticator-App hinzugefügt',
        body: 'Guten Tag,\n\nIhrem Konto in der Anwendung dMb Global Projekt 2027 wurde eine Authenticator-App hinzugefügt.',
      },
      en: {
        subject: 'Authenticator app added',
        body: 'Hello,\n\nAn authenticator app was added to your account in the dMb Global Project 2027 application.',
      },
    },
  },
  SECOND_FACTOR_TOTP_REMOVED: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Usunięto aplikację uwierzytelniającą',
        body: 'Dzień dobry,\n\nZ Twojego konta w aplikacji dMb Global Projekt 2027 usunięto aplikację uwierzytelniającą.',
      },
      de: {
        subject: 'Authenticator-App entfernt',
        body: 'Guten Tag,\n\nVon Ihrem Konto in der Anwendung dMb Global Projekt 2027 wurde eine Authenticator-App entfernt.',
      },
      en: {
        subject: 'Authenticator app removed',
        body: 'Hello,\n\nAn authenticator app was removed from your account in the dMb Global Project 2027 application.',
      },
    },
  },
  SECOND_FACTOR_PASSKEY_ADDED: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Dodano klucz dostępu',
        body: 'Dzień dobry,\n\nDo Twojego konta w aplikacji dMb Global Projekt 2027 dodano klucz dostępu.',
      },
      de: {
        subject: 'Passkey hinzugefügt',
        body: 'Guten Tag,\n\nIhrem Konto in der Anwendung dMb Global Projekt 2027 wurde ein Passkey hinzugefügt.',
      },
      en: {
        subject: 'Passkey added',
        body: 'Hello,\n\nA passkey was added to your account in the dMb Global Project 2027 application.',
      },
    },
  },
  SECOND_FACTOR_PASSKEY_REMOVED: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Usunięto klucz dostępu',
        body: 'Dzień dobry,\n\nZ Twojego konta w aplikacji dMb Global Projekt 2027 usunięto klucz dostępu.',
      },
      de: {
        subject: 'Passkey entfernt',
        body: 'Guten Tag,\n\nVon Ihrem Konto in der Anwendung dMb Global Projekt 2027 wurde ein Passkey entfernt.',
      },
      en: {
        subject: 'Passkey removed',
        body: 'Hello,\n\nA passkey was removed from your account in the dMb Global Project 2027 application.',
      },
    },
  },
  SECOND_FACTOR_EMAIL_CODE_OFF: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Kod e-mail wyłączony',
        body: 'Dzień dobry,\n\nNa Twoim koncie w aplikacji dMb Global Projekt 2027 wyłączono kod e-mail. Drugim składnikiem jest klucz dostępu, aplikacja uwierzytelniająca albo kod zapasowy.',
      },
      de: {
        subject: 'E-Mail-Code ausgeschaltet',
        body: 'Guten Tag,\n\nFür Ihr Konto in der Anwendung dMb Global Projekt 2027 wurde der E-Mail-Code ausgeschaltet. Zweiter Faktor ist ein Passkey, eine Authenticator-App oder ein Wiederherstellungscode.',
      },
      en: {
        subject: 'E-mail code turned off',
        body: 'Hello,\n\nThe e-mail code was turned off for your account in the dMb Global Project 2027 application. The second factor is a passkey, an authenticator app or a recovery code.',
      },
    },
  },
  SECOND_FACTOR_EMAIL_CODE_ON: {
    placeholders: [],
    required: [],
    warning: {
      pl: 'Jeśli to nie Twoja decyzja, skontaktuj się z osobą z górnej linii.',
      de: 'Wenn das nicht Ihre Entscheidung war, wenden Sie sich an eine Person Ihrer oberen Linie.',
      en: 'If this was not your decision, contact a person in your upline.',
    },
    content: {
      pl: {
        subject: 'Kod e-mail włączony',
        body: 'Dzień dobry,\n\nNa Twoim koncie w aplikacji dMb Global Projekt 2027 włączono z powrotem kod e-mail.',
      },
      de: {
        subject: 'E-Mail-Code eingeschaltet',
        body: 'Guten Tag,\n\nFür Ihr Konto in der Anwendung dMb Global Projekt 2027 wurde der E-Mail-Code wieder eingeschaltet.',
      },
      en: {
        subject: 'E-mail code turned on',
        body: 'Hello,\n\nThe e-mail code was turned on again for your account in the dMb Global Project 2027 application.',
      },
    },
  },
  PROFILE_COMPLETED: {
    placeholders: ['name', 'link'],
    required: ['name', 'link'],
    content: {
      pl: {
        subject: 'Profil uzupełniony: {name}',
        body: 'Dzień dobry,\n\n{name} uzupełnia profil i czeka na aktywację konta w aplikacji dMb Global Projekt 2027.\n\nPrzejdź do konta: {link}',
      },
      de: {
        subject: 'Profil vervollständigt: {name}',
        body: 'Guten Tag,\n\n{name} hat das Profil vervollständigt und wartet in der Anwendung dMb Global Projekt 2027 auf die Aktivierung des Kontos.\n\nZum Konto: {link}',
      },
      en: {
        subject: 'Profile completed: {name}',
        body: 'Hello,\n\n{name} has completed their profile and is waiting for the account to be activated in the dMb Global Project 2027 application.\n\nOpen the account: {link}',
      },
    },
  },
  PROMOTED: {
    placeholders: ['link'],
    required: ['link'],
    content: {
      pl: {
        subject: 'Jesteś Platyną w dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\nTwoje konto w aplikacji dMb Global Projekt 2027 ma od teraz rolę Platinum. Twoja organizacja jest odrębna i sam nią zarządzasz: aktywujesz konta, nadajesz role i statusy oraz zapraszasz nowe osoby.\n\nPrzejdź do aplikacji: {link}',
      },
      de: {
        subject: 'Sie sind Platin in dMb Global Projekt 2027',
        body: 'Guten Tag,\n\nIhr Konto in der Anwendung dMb Global Projekt 2027 hat ab sofort die Rolle Platinum. Ihre Organisation ist eigenständig und Sie verwalten sie selbst: Sie aktivieren Konten, vergeben Rollen und Status und laden neue Personen ein.\n\nZur Anwendung: {link}',
      },
      en: {
        subject: 'You are a Platinum in dMb Global Project 2027',
        body: 'Hello,\n\nYour account in the dMb Global Project 2027 application now has the Platinum role. Your organization is separate and you manage it yourself: you activate accounts, give roles and statuses and invite new people.\n\nOpen the application: {link}',
      },
    },
  },
  RECOMMENDER_MOVED: {
    placeholders: ['name'],
    required: ['name'],
    content: {
      pl: {
        subject: 'Zmiana rekomendującego w dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\nTwoim rekomendującym w aplikacji dMb Global Projekt 2027 jest od teraz: {name}.',
      },
      de: {
        subject: 'Änderung des Sponsors in dMb Global Projekt 2027',
        body: 'Guten Tag,\n\nIhr Sponsor in der Anwendung dMb Global Projekt 2027 ist ab sofort: {name}.',
      },
      en: {
        subject: 'Change of sponsor in dMb Global Project 2027',
        body: 'Hello,\n\nYour sponsor in the dMb Global Project 2027 application is now: {name}.',
      },
    },
  },
  RECOMMENDER_NEW: {
    placeholders: ['name'],
    required: ['name'],
    content: {
      pl: {
        subject: 'Zmiana rekomendującego w dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\n{name} jest od teraz w Twojej dolnej linii w aplikacji dMb Global Projekt 2027, razem ze swoją dolną linią.',
      },
      de: {
        subject: 'Änderung des Sponsors in dMb Global Projekt 2027',
        body: 'Guten Tag,\n\n{name} gehört ab sofort zu Ihrer Downline in der Anwendung dMb Global Projekt 2027, zusammen mit der eigenen Downline.',
      },
      en: {
        subject: 'Change of sponsor in dMb Global Project 2027',
        body: 'Hello,\n\n{name} is now in your downline in the dMb Global Project 2027 application, together with their own downline.',
      },
    },
  },
  RECOMMENDER_PREVIOUS: {
    placeholders: ['name'],
    required: ['name'],
    content: {
      pl: {
        subject: 'Zmiana rekomendującego w dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\nZmienił się rekomendujący osoby {name} w aplikacji dMb Global Projekt 2027. Nie jesteś już rekomendującym tej osoby. W razie wątpliwości skontaktuj się ze swoją Platyną.',
      },
      de: {
        subject: 'Änderung des Sponsors in dMb Global Projekt 2027',
        body: 'Guten Tag,\n\nDer Sponsor von {name} in der Anwendung dMb Global Projekt 2027 hat sich geändert. Sie sind nicht mehr Sponsor dieser Person. Bei Fragen wenden Sie sich bitte an Ihren Platin.',
      },
      en: {
        subject: 'Change of sponsor in dMb Global Project 2027',
        body: "Hello,\n\nThe sponsor of {name} in the dMb Global Project 2027 application has changed. You are no longer this person's sponsor. If in doubt, please contact your Platinum.",
      },
    },
  },
  CARETAKER_NEW: {
    placeholders: ['link'],
    required: ['link'],
    content: {
      pl: {
        subject: 'Zmiana opiekuna kontaktu w dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\nNa Twojej liście w aplikacji dMb Global Projekt 2027 jest nowy kontakt.\n\n{link}',
      },
      de: {
        subject: 'Betreuerwechsel bei einem Kontakt in dMb Global Projekt 2027',
        body: 'Guten Tag,\n\nAuf Ihrer Liste in der Anwendung dMb Global Projekt 2027 steht ein neuer Kontakt.\n\n{link}',
      },
      en: {
        subject:
          'Change of care Partner for a contact in dMb Global Project 2027',
        body: 'Hello,\n\nThere is a new contact on your list in the dMb Global Project 2027 application.\n\n{link}',
      },
    },
  },
  CARETAKER_PREVIOUS: {
    placeholders: ['link'],
    required: ['link'],
    content: {
      pl: {
        subject: 'Zmiana opiekuna kontaktu w dMb Global Projekt 2027',
        body: 'Dzień dobry,\n\nJeden z Twoich kontaktów w aplikacji dMb Global Projekt 2027 ma teraz innego opiekuna.\n\n{link}',
      },
      de: {
        subject: 'Betreuerwechsel bei einem Kontakt in dMb Global Projekt 2027',
        body: 'Guten Tag,\n\nEiner Ihrer Kontakte in der Anwendung dMb Global Projekt 2027 hat jetzt eine andere Betreuung.\n\n{link}',
      },
      en: {
        subject:
          'Change of care Partner for a contact in dMb Global Project 2027',
        body: 'Hello,\n\nOne of your contacts in the dMb Global Project 2027 application now has another care Partner.\n\n{link}',
      },
    },
  },
};
