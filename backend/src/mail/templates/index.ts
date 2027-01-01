import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  type Locale,
} from '../../common/locales.js';
import type { SystemMessageKind } from '../../db/schema/contacts.js';
import type { MailMessage } from '../mail.types.js';
import {
  type ContactMessageMailPayload,
  renderContactMessage,
} from './contact-message.js';
import { type OrgMailingMailPayload, renderOrgMailing } from './org-mailing.js';
import {
  describeSystemMessage,
  isSystemType,
  renderSystemMessage,
  type SystemPayloads,
  type SystemType,
} from './system.js';

/** A draft the SuperAdministrator sends to themselves, filled with made-up values. */
export interface MessageTestMailPayload {
  kind: SystemMessageKind;
  content: { subject: string; body: string };
  values: Record<string, string>;
}

/** Template name -> the data it needs. New messages are added here. */
export interface NotificationPayloads extends SystemPayloads {
  orgMailing: OrgMailingMailPayload;
  contactMessage: ContactMessageMailPayload;
  messageTest: MessageTestMailPayload;
}
export type NotificationType = keyof NotificationPayloads;

/** Messages whose text does not come from `system-messages.ts`. */
const RENDERERS: {
  [T in Exclude<NotificationType, SystemType>]: (
    payload: NotificationPayloads[T],
    locale: Locale,
  ) => Omit<MailMessage, 'to'>;
} = {
  orgMailing: renderOrgMailing,
  contactMessage: renderContactMessage,
  messageTest: (payload, locale) =>
    renderSystemMessage(payload.kind, locale, payload.values, payload.content),
};

/** An unknown or unsupported language falls back to Polish (rule 10). */
export function resolveLocale(locale: string): Locale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(locale)
    ? (locale as Locale)
    : DEFAULT_LOCALE;
}

export function isNotificationType(type: string): type is NotificationType {
  return type in RENDERERS || isSystemType(type);
}

/** `wording` replaces the built-in text of a system message. */
export function renderMail<T extends NotificationType>(
  type: T,
  payload: NotificationPayloads[T],
  locale: string,
  to: string,
  wording?: { subject: string; body: string },
): MailMessage {
  const language = resolveLocale(locale);
  if (isSystemType(type)) {
    const { kind, values } = describeSystemMessage(
      type,
      payload as unknown as SystemPayloads[typeof type],
      language,
    );
    return { to, ...renderSystemMessage(kind, language, values, wording) };
  }
  const render = RENDERERS[type as keyof typeof RENDERERS] as unknown as (
    payload: unknown,
    locale: Locale,
  ) => Omit<MailMessage, 'to'>;
  return { to, ...render(payload, language) };
}
