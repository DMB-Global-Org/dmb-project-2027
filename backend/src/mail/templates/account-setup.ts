import type { Locale } from '../../common/locales.js';
import { escapeHtml, formatDeadline } from './invitation.js';

export interface AccountSetupMailPayload {
  /** Full link to set the password, including the token. */
  url: string;
  /** ISO timestamp. */
  expiresAt: string;
  /** Name of the person who sends the link; left out when they have not given one. */
  senderName?: string;
}

interface Texts {
  subject: string;
  greeting: string;
  body: string;
  sentBy: (name: string) => string;
  steps: string;
  action: string;
  validUntil: (when: string) => string;
  ignore: string;
}

// Decision 96: the account was created from the Amway structure export.
const TEXTS: Record<Locale, Texts> = {
  pl: {
    subject: 'Twoje konto w dMb Global Projekt 2027',
    greeting: 'Dzień dobry,',
    body: 'w aplikacji dMb Global Projekt 2027 założyliśmy Twoje konto na podstawie Twojej struktury w Amway.',
    sentBy: (name) => `Link wysyła: ${name}.`,
    steps:
      'Ustaw hasło, a potem uzupełnij profil i zaakceptuj zgody. Po tym Twoje konto zostanie aktywowane.',
    action: 'Ustaw hasło',
    validUntil: (when) => `Link jest ważny do ${when}.`,
    ignore:
      'Jeśli nie chcesz korzystać z aplikacji, zignoruj tę wiadomość; konto pozostanie nieaktywne.',
  },
  de: {
    subject: 'Ihr Konto bei dMb Global Projekt 2027',
    greeting: 'Guten Tag,',
    body: 'in der Anwendung dMb Global Projekt 2027 haben wir Ihr Konto anhand Ihrer Struktur bei Amway angelegt.',
    sentBy: (name) => `Der Link kommt von: ${name}.`,
    steps:
      'Legen Sie ein Passwort fest, vervollständigen Sie dann das Profil und akzeptieren Sie die Einwilligungen. Danach wird Ihr Konto aktiviert.',
    action: 'Passwort festlegen',
    validUntil: (when) => `Der Link ist gültig bis ${when}.`,
    ignore:
      'Wenn Sie die Anwendung nicht nutzen möchten, ignorieren Sie diese Nachricht; das Konto bleibt inaktiv.',
  },
  en: {
    subject: 'Your account in dMb Global Project 2027',
    greeting: 'Hello,',
    body: 'we have created your account in the dMb Global Project 2027 application based on your Amway structure.',
    sentBy: (name) => `Link sent by: ${name}.`,
    steps:
      'Set a password, then complete your profile and accept the consents. After that your account will be activated.',
    action: 'Set password',
    validUntil: (when) => `The link is valid until ${when}.`,
    ignore:
      'If you do not want to use the application, please ignore this message; the account stays inactive.',
  },
};

export function renderAccountSetup(
  payload: AccountSetupMailPayload,
  locale: Locale,
) {
  const t = TEXTS[locale];
  const when = formatDeadline(payload.expiresAt, locale);
  const sentBy = payload.senderName ? [t.sentBy(payload.senderName)] : [];
  const text = [
    t.greeting,
    '',
    t.body,
    ...sentBy,
    t.steps,
    '',
    `${t.action}: ${payload.url}`,
    '',
    t.validUntil(when),
    t.ignore,
  ].join('\n');
  const html = [
    `<p>${t.greeting}</p>`,
    `<p>${[t.body, ...sentBy].map(escapeHtml).join('<br>')}</p>`,
    `<p>${escapeHtml(t.steps)}</p>`,
    `<p><a href="${escapeHtml(payload.url)}">${escapeHtml(t.action)}</a></p>`,
    `<p>${escapeHtml(t.validUntil(when))}<br>${escapeHtml(t.ignore)}</p>`,
  ].join('\n');
  return { subject: t.subject, text, html };
}
