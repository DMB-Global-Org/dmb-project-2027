import type { Locale } from '../../common/locales.js';
import type { SystemMessageKind } from '../../db/schema/contacts.js';
import { escapeHtml, formatDeadline } from './html.js';
import { SYSTEM_MESSAGES } from './system-messages.js';

export interface InvitationMailPayload {
  /** Full registration link, including the token. */
  url: string;
  kind: 'PARTNER' | 'PLATINUM';
  /** ISO timestamp. */
  expiresAt: string;
  /** Name of the person who invites; left out when they have not given one. */
  inviterName?: string;
}

export interface AccountSetupMailPayload {
  /** Full link to set the password, including the token. */
  url: string;
  /** ISO timestamp. */
  expiresAt: string;
  /** Name of the person who sends the link; left out when they have not given one. */
  senderName?: string;
}

export interface PasswordResetMailPayload {
  /** Holds the secret token; the outbox clears the payload after sending. */
  url: string;
  validMinutes: number;
}

export type PasswordChangedMailPayload = Record<string, never>;

export interface EmailVerificationMailPayload {
  /** The six digits. A secret: the outbox clears the payload after sending. */
  code: string;
  /** How long the code works, in minutes. */
  validMinutes: number;
}

export type SecondFactorCodeMailPayload = EmailVerificationMailPayload;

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

export interface ProfileCompletedMailPayload {
  /** Name of the account owner, as they typed it. */
  accountName: string;
  /** Page of the account in the application. */
  url: string;
}

export interface PromotedMailPayload {
  /** The application page to start from. */
  url: string;
}

export interface RecommenderChangedMailPayload {
  /** To whom: the person who was moved, their new sponsor or their previous one. */
  variant: 'moved' | 'newRecommender' | 'previousRecommender';
  /** The person who was moved (name, or e-mail when they have no name yet). */
  personName: string;
  /**
   * The new sponsor (name, or e-mail when they have no name yet). Empty for
   * `previousRecommender`, who is not told where the person went.
   */
  recommenderName: string;
}

/** Names nobody: who it is about is in the application (decision 149). */
export interface CaretakerChangedMailPayload {
  variant: 'newCaretaker' | 'previousCaretaker';
  url: string;
}

export interface SystemPayloads {
  invitation: InvitationMailPayload;
  accountSetup: AccountSetupMailPayload;
  passwordReset: PasswordResetMailPayload;
  passwordChanged: PasswordChangedMailPayload;
  emailVerification: EmailVerificationMailPayload;
  secondFactorCode: SecondFactorCodeMailPayload;
  secondFactorChanged: SecondFactorChangedMailPayload;
  profileCompleted: ProfileCompletedMailPayload;
  promoted: PromotedMailPayload;
  recommenderChanged: RecommenderChangedMailPayload;
  caretakerChanged: CaretakerChangedMailPayload;
}
export type SystemType = keyof SystemPayloads;

interface Described {
  kind: SystemMessageKind;
  values: Record<string, string>;
}

/** Which wording a queued message uses, and what goes into it. */
const DESCRIBE: {
  [T in SystemType]: (payload: SystemPayloads[T], locale: Locale) => Described;
} = {
  invitation: (p, locale) => ({
    kind: `INVITATION_${p.kind}`,
    values: {
      link: p.url,
      validUntil: formatDeadline(p.expiresAt, locale),
      name: p.inviterName ?? '',
    },
  }),
  accountSetup: (p, locale) => ({
    kind: 'ACCOUNT_SETUP',
    values: {
      link: p.url,
      validUntil: formatDeadline(p.expiresAt, locale),
      name: p.senderName ?? '',
    },
  }),
  passwordReset: (p) => ({
    kind: 'PASSWORD_RESET',
    values: { link: p.url, minutes: String(p.validMinutes) },
  }),
  passwordChanged: () => ({ kind: 'PASSWORD_CHANGED', values: {} }),
  emailVerification: (p) => ({
    kind: 'EMAIL_VERIFICATION',
    values: { code: p.code, minutes: String(p.validMinutes) },
  }),
  secondFactorCode: (p) => ({
    kind: 'SECOND_FACTOR_CODE',
    values: { code: p.code, minutes: String(p.validMinutes) },
  }),
  secondFactorChanged: (p) => ({
    kind: `SECOND_FACTOR_${
      p.change.replace(/[A-Z]/g, '_$&').toUpperCase() as Uppercase<string>
    }` as SystemMessageKind,
    values: {},
  }),
  profileCompleted: (p) => ({
    kind: 'PROFILE_COMPLETED',
    values: { name: p.accountName, link: p.url },
  }),
  promoted: (p) => ({ kind: 'PROMOTED', values: { link: p.url } }),
  recommenderChanged: (p) => ({
    kind: {
      moved: 'RECOMMENDER_MOVED' as const,
      newRecommender: 'RECOMMENDER_NEW' as const,
      previousRecommender: 'RECOMMENDER_PREVIOUS' as const,
    }[p.variant],
    values: {
      name: p.variant === 'moved' ? p.recommenderName : p.personName,
    },
  }),
  caretakerChanged: (p) => ({
    kind: p.variant === 'newCaretaker' ? 'CARETAKER_NEW' : 'CARETAKER_PREVIOUS',
    values: { link: p.url },
  }),
};

export const isSystemType = (type: string): type is SystemType =>
  type in DESCRIBE;

export function describeSystemMessage<T extends SystemType>(
  type: T,
  payload: SystemPayloads[T],
  locale: Locale,
): Described {
  return DESCRIBE[type](payload, locale);
}

const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/**
 * Fills a wording. Blank lines separate paragraphs. A line that needs a value
 * nobody has is left out; "Label: {link}" becomes a link named "Label".
 */
export function renderSystemMessage(
  kind: SystemMessageKind,
  locale: Locale,
  values: Record<string, string>,
  content: { subject: string; body: string } = SYSTEM_MESSAGES[kind].content[
    locale
  ],
) {
  const fill = (line: string, own: Record<string, string>) =>
    line.replace(/\{(\w+)\}/g, (whole, key: string) => own[key] ?? whole);
  const shown = values.code ? { ...values, code: spaced(values.code) } : values;
  const paragraphs = content.body
    .trim()
    .split(/\n{2,}/)
    .map((part) =>
      part
        .split('\n')
        .filter(
          (line) =>
            ![...line.matchAll(/\{(\w+)\}/g)].some((m) => values[m[1]!] === ''),
        )
        // The template line says how it looks, not what a name contains.
        .map((line) => ({ line, text: fill(line, shown) })),
    )
    .filter((lines) => lines.length > 0);

  const warning = SYSTEM_MESSAGES[kind].warning?.[locale];
  if (warning) {
    const note = { line: '', text: warning };
    const last = paragraphs.at(-1);
    // A code keeps its own paragraph, which is what makes it stand out.
    if (last && !(last.length === 1 && last[0]!.line.trim() === '{code}')) {
      last.push(note);
    } else {
      paragraphs.push([note]);
    }
  }

  const anchor = (label: string) =>
    `<a href="${escapeHtml(values.link ?? '')}">${escapeHtml(label)}</a>`;
  const toHtml = ({ line, text }: { line: string; text: string }) => {
    const label = /^(.*?):\s*\{link\}\s*$/.exec(line)?.[1];
    if (label) return anchor(fill(label, shown));
    const escaped = escapeHtml(text);
    return line.includes('{link}')
      ? escaped.replaceAll(escapeHtml(values.link ?? ''), () =>
          anchor(values.link ?? ''),
        )
      : escaped;
  };

  return {
    // A name must not add lines to the message headers.
    subject: fill(content.subject, values).replace(/\s+/g, ' '),
    text: paragraphs
      .map((lines) => lines.map((l) => l.text).join('\n'))
      .join('\n\n'),
    html: paragraphs
      .map((lines) =>
        lines.length === 1 && lines[0]!.line.trim() === '{code}'
          ? `<p style="font-size:28px;font-weight:bold;letter-spacing:4px">${escapeHtml(lines[0]!.text)}</p>`
          : `<p>${lines.map(toHtml).join('<br>')}</p>`,
      )
      .join('\n'),
  };
}
