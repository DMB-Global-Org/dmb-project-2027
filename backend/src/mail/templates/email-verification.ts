import type { Locale } from '../../common/locales.js';
import { escapeHtml } from './invitation.js';

export interface EmailVerificationMailPayload {
  /** The six digits. A secret: the outbox clears the payload after sending. */
  code: string;
  /** How long the code works, in minutes. */
  validMinutes: number;
}

interface Texts {
  subject: (code: string) => string;
  greeting: string;
  body: string;
  validFor: (minutes: number) => string;
  ignore: string;
}

// Decision 116: the code proves the address while a password is being set.
const TEXTS: Record<Locale, Texts> = {
  pl: {
    subject: (code) => `Kod weryfikacyjny dMb Global: ${code}`,
    greeting: 'Dzień dobry,',
    body: 'Twój kod weryfikacyjny adresu e-mail w aplikacji dMb Global Projekt 2027:',
    validFor: (minutes) =>
      `Odbierz kod i wpisz go w aplikacji w ciągu ${minutes} minut.`,
    ignore:
      'Jeśli prośba o kod nie pochodzi od Ciebie, zignoruj tę wiadomość. Nikomu nie podawaj kodu.',
  },
  de: {
    subject: (code) => `Bestätigungscode dMb Global: ${code}`,
    greeting: 'Guten Tag,',
    body: 'Ihr Bestätigungscode für die E-Mail-Adresse in der Anwendung dMb Global Projekt 2027:',
    validFor: (minutes) =>
      `Rufen Sie den Code ab und geben Sie ihn innerhalb von ${minutes} Minuten in der Anwendung ein.`,
    ignore:
      'Wenn Sie den Code nicht angefordert haben, ignorieren Sie diese Nachricht. Geben Sie den Code an niemanden weiter.',
  },
  en: {
    subject: (code) => `dMb Global verification code: ${code}`,
    greeting: 'Hello,',
    body: 'Your e-mail verification code for the dMb Global Project 2027 application:',
    validFor: (minutes) =>
      `Get the code and enter it in the application within ${minutes} minutes.`,
    ignore:
      'If you did not ask for this code, please ignore this message. Never share the code with anyone.',
  },
};

export function renderEmailVerification(
  payload: EmailVerificationMailPayload,
  locale: Locale,
) {
  const t = TEXTS[locale];
  const spaced = `${payload.code.slice(0, 3)} ${payload.code.slice(3)}`;
  const text = [
    t.greeting,
    '',
    t.body,
    '',
    spaced,
    '',
    t.validFor(payload.validMinutes),
    t.ignore,
  ].join('\n');
  const html = [
    `<p>${t.greeting}</p>`,
    `<p>${escapeHtml(t.body)}</p>`,
    `<p style="font-size:28px;font-weight:bold;letter-spacing:4px">${escapeHtml(spaced)}</p>`,
    `<p>${escapeHtml(t.validFor(payload.validMinutes))}<br>${escapeHtml(t.ignore)}</p>`,
  ].join('\n');
  return { subject: t.subject(payload.code), text, html };
}
