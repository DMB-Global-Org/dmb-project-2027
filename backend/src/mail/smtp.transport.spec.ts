import { MailError } from './mail.types.js';
import { SmtpTransport } from './smtp.transport.js';

const message = {
  to: 'anna@example.com',
  subject: 'Temat',
  text: 'Treść',
  html: '<p>Treść</p>',
};

const transportWith = (sendMail: (options: object) => Promise<unknown>) =>
  new SmtpTransport({
    host: '127.0.0.1',
    port: 1025,
    fromEmail: 'no-reply@localhost.test',
    fromName: 'dMb',
    transporter: { sendMail },
  });

describe('SmtpTransport', () => {
  it('hands the message over with the configured sender', async () => {
    const sendMail = vi.fn<(options: object) => Promise<unknown>>().mockResolvedValue({});
    await transportWith(sendMail).send(message);
    expect(sendMail).toHaveBeenCalledWith({
      ...message,
      from: { address: 'no-reply@localhost.test', name: 'dMb' },
    });
  });

  it.each([
    ['a 5xx reply', { responseCode: 550 }, true],
    ['a 4xx reply', { responseCode: 451 }, false],
    ['no connection', { code: 'ECONNREFUSED' }, false],
  ])('after %s: permanent = %s', async (_name, failure, permanent) => {
    const sendMail = vi
      .fn<(options: object) => Promise<unknown>>()
      .mockRejectedValue(Object.assign(new Error('failed'), failure));
    const error: unknown = await transportWith(sendMail)
      .send(message)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MailError);
    expect((error as MailError).permanent).toBe(permanent);
  });
});
