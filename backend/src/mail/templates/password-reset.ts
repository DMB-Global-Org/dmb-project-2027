import type { Locale } from '../../common/locales.js';
import { escapeHtml } from './invitation.js';

export interface PasswordResetMailPayload {
  /** Holds the secret token; the outbox clears the payload after sending. */
  url: string;
  validMinutes: number;
}

export type PasswordChangedMailPayload = Record<string, never>;

interface ResetTexts {
  subject: string;
  greeting: string;
  body: string;
  action: string;
  validFor: (minutes: number) => string;
  ignore: string;
}

const RESET_TEXTS: Record<Locale, ResetTexts> = {
  pl: {
    subject: 'Ustawienie nowego hasła w dMb Global',
    greeting: 'Dzień dobry,',
    body: 'Otrzymaliśmy prośbę o nowe hasło do Twojego konta w aplikacji dMb Global Projekt 2027.',
    action: 'Ustaw nowe hasło',
    validFor: (minutes) =>
      `Link jest ważny ${minutes} minut i działa tylko raz.`,
    ignore:
      'Jeśli to nie Ty, zignoruj tę wiadomość: hasło się nie zmieni. Nikomu nie przekazuj tego linku.',
  },
  de: {
    subject: 'Neues Passwort für dMb Global festlegen',
    greeting: 'Guten Tag,',
    body: 'Wir haben eine Anfrage nach einem neuen Passwort für Ihr Konto in der Anwendung dMb Global Projekt 2027 erhalten.',
    action: 'Neues Passwort festlegen',
    validFor: (minutes) =>
      `Der Link ist ${minutes} Minuten gültig und funktioniert nur einmal.`,
    ignore:
      'Wenn das nicht von Ihnen kam, ignorieren Sie diese Nachricht: Das Passwort bleibt unverändert. Geben Sie den Link an niemanden weiter.',
  },
  en: {
    subject: 'Set a new password for dMb Global',
    greeting: 'Hello,',
    body: 'We received a request for a new password for your account in the dMb Global Project 2027 application.',
    action: 'Set a new password',
    validFor: (minutes) => `The link works for ${minutes} minutes, once.`,
    ignore:
      'If this was not you, ignore this message: your password stays as it is. Never pass the link on.',
  },
};

export function renderPasswordReset(
  payload: PasswordResetMailPayload,
  locale: Locale,
) {
  const t = RESET_TEXTS[locale];
  const validFor = t.validFor(payload.validMinutes);
  const url = escapeHtml(payload.url);
  return {
    subject: t.subject,
    text: [
      t.greeting,
      '',
      t.body,
      '',
      `${t.action}: ${payload.url}`,
      '',
      validFor,
      t.ignore,
    ].join('\n'),
    html: [
      `<p>${t.greeting}</p>`,
      `<p>${escapeHtml(t.body)}</p>`,
      `<p><a href="${url}">${escapeHtml(t.action)}</a></p>`,
      `<p>${escapeHtml(validFor)}<br>${escapeHtml(t.ignore)}</p>`,
    ].join('\n'),
  };
}

const CHANGED_TEXTS: Record<
  Locale,
  { subject: string; greeting: string; body: string; warning: string }
> = {
  pl: {
    subject: 'Hasło w dMb Global zostało zmienione',
    greeting: 'Dzień dobry,',
    body: 'Hasło do Twojego konta w aplikacji dMb Global Projekt 2027 zostało zmienione. Wszystkie urządzenia zostały wylogowane.',
    warning:
      'Jeśli to nie Twoja zmiana, ustaw od razu nowe hasło przez „Nie pamiętam hasła” i skontaktuj się z osobą z górnej linii.',
  },
  de: {
    subject: 'Ihr Passwort für dMb Global wurde geändert',
    greeting: 'Guten Tag,',
    body: 'Das Passwort Ihres Kontos in der Anwendung dMb Global Projekt 2027 wurde geändert. Alle Geräte wurden abgemeldet.',
    warning:
      'Wenn Sie das nicht waren, legen Sie sofort über „Passwort vergessen“ ein neues Passwort fest und wenden Sie sich an eine Person Ihrer oberen Linie.',
  },
  en: {
    subject: 'Your dMb Global password was changed',
    greeting: 'Hello,',
    body: 'The password of your account in the dMb Global Project 2027 application was changed. All devices were signed out.',
    warning:
      'If this was not you, set a new password at once with “I forgot my password” and contact a person in your upline.',
  },
};

export function renderPasswordChanged(
  _payload: PasswordChangedMailPayload,
  locale: Locale,
) {
  const t = CHANGED_TEXTS[locale];
  return {
    subject: t.subject,
    text: [t.greeting, '', t.body, t.warning].join('\n'),
    html: [
      `<p>${t.greeting}</p>`,
      `<p>${escapeHtml(t.body)}<br>${escapeHtml(t.warning)}</p>`,
    ].join('\n'),
  };
}
