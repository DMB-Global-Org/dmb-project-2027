import { escapeHtml } from './invitation.js';

export interface ContactMessageMailPayload {
  /** The wording in the recipient's language, with {placeholders}. */
  subject: string;
  body: string;
  /** `link` is the confirmation link; the other values are plain text. */
  values: Record<string, string>;
}

export const fill = (text: string, values: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

export function renderContactMessage(payload: ContactMessageMailPayload) {
  const text = fill(payload.body, payload.values).trim();
  const link = payload.values.link ? escapeHtml(payload.values.link) : null;
  const html = text
    .split(/\n{2,}/)
    .map((part) => escapeHtml(part.trim()).replaceAll('\n', '<br>'))
    .filter(Boolean)
    .map((part) =>
      link ? part.replaceAll(link, `<a href="${link}">${link}</a>`) : part,
    )
    .map((part) => `<p>${part}</p>`)
    .join('\n');
  return {
    // A name must not add lines to the message headers.
    subject: fill(payload.subject, payload.values).replace(/\s+/g, ' '),
    text,
    html,
  };
}
