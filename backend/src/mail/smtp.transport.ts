import { createTransport } from 'nodemailer';
import {
  MailError,
  type MailMessage,
  type MailTransport,
} from './mail.types.js';

/** The part of a nodemailer transporter that is used here. */
interface Sender {
  sendMail(options: {
    from: { address: string; name: string };
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<unknown>;
}

export interface SmtpOptions {
  host: string;
  port: number;
  fromEmail: string;
  fromName: string;
  /** Injectable for tests. */
  transporter?: Sender;
}

/**
 * Plain SMTP without authentication, for a local mail catcher (Mailpit from
 * docker-compose.yml). Production sends through MailerSend.
 */
export class SmtpTransport implements MailTransport {
  private readonly transporter: Sender;

  constructor(private readonly options: SmtpOptions) {
    this.transporter =
      options.transporter ??
      createTransport({
        host: options.host,
        port: options.port,
        secure: false,
        ignoreTLS: true,
        connectionTimeout: 5_000,
        greetingTimeout: 5_000,
        socketTimeout: 15_000,
      });
  }

  async send(message: MailMessage): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: { address: this.options.fromEmail, name: this.options.fromName },
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
    } catch (error) {
      const code = (error as { responseCode?: number }).responseCode;
      // 5xx is a refusal; anything else (catcher not running, 4xx) is worth a retry.
      const permanent = code !== undefined && code >= 500;
      throw new MailError(`SMTP: ${String(error)}`, permanent);
    }
  }
}
