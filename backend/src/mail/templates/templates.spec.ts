import { renderMail, resolveLocale } from './index.js';

const PAYLOAD = {
  url: 'https://app.example.com/register/abc_DEF-123',
  kind: 'PARTNER' as const,
  expiresAt: '2026-12-01T10:30:00.000Z',
};

describe('invitation e-mail', () => {
  it.each([
    ['pl', 'Zaproszenie do dMb Global Projekt 2027', 'Załóż konto'],
    ['de', 'Einladung zu dMb Global Projekt 2027', 'Konto anlegen'],
    ['en', 'Invitation to dMb Global Project 2027', 'Create account'],
  ])('is written in %s', (locale, subject, action) => {
    const mail = renderMail('invitation', PAYLOAD, locale, 'jan@example.com');

    expect(mail.to).toBe('jan@example.com');
    expect(mail.subject).toBe(subject);
    expect(mail.text).toContain(`${action}: ${PAYLOAD.url}`);
    expect(mail.html).toContain(`href="${PAYLOAD.url}"`);
  });

  it('falls back to Polish for a language it does not know', () => {
    expect(resolveLocale('fr')).toBe('pl');
    expect(resolveLocale('')).toBe('pl');
    expect(renderMail('invitation', PAYLOAD, 'fr', 'a@b.pl').subject).toBe(
      'Zaproszenie do dMb Global Projekt 2027',
    );
  });

  it('names the deadline in Warsaw time', () => {
    const mail = renderMail('invitation', PAYLOAD, 'en', 'a@b.pl');
    // 10:30 UTC is 11:30 in Warsaw in December.
    expect(mail.text).toContain('11:30');
  });

  it('says whether the account is a Platinum one', () => {
    const platinum = renderMail(
      'invitation',
      { ...PAYLOAD, kind: 'PLATINUM' },
      'en',
      'a@b.pl',
    );
    expect(platinum.text).toContain('Platinum');
    expect(
      renderMail('invitation', PAYLOAD, 'en', 'a@b.pl').text,
    ).not.toContain('Platinum');
  });

  it('escapes the link in the HTML part', () => {
    const mail = renderMail(
      'invitation',
      { ...PAYLOAD, url: 'https://x.test/?a=1&b="2"<script>' },
      'en',
      'a@b.pl',
    );
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&amp;b=&quot;2&quot;&lt;script&gt;');
  });
});

describe('invitation e-mail: inviter name', () => {
  it('names the inviter when known and says nothing otherwise', () => {
    const named = renderMail(
      'invitation',
      { ...PAYLOAD, inviterName: 'Jan <Kowalski>' },
      'pl',
      'a@b.pl',
    );
    expect(named.text).toContain('Zaprasza Cię: Jan <Kowalski>.');
    expect(named.html).toContain('Jan &lt;Kowalski&gt;');
    expect(
      renderMail('invitation', PAYLOAD, 'pl', 'a@b.pl').text,
    ).not.toContain('Zaprasza Cię');
  });
});

describe('profile completed e-mail', () => {
  const payload = {
    accountName: 'Anna Nowak',
    url: 'https://app.example.com/accounts/123',
  };

  it.each([
    ['pl', 'Profil uzupełniony: Anna Nowak', 'Przejdź do konta'],
    ['de', 'Profil vervollständigt: Anna Nowak', 'Zum Konto'],
    ['en', 'Profile completed: Anna Nowak', 'Open the account'],
  ])('is written in %s', (locale, subject, action) => {
    const mail = renderMail('profileCompleted', payload, locale, 'p@b.pl');

    expect(mail.to).toBe('p@b.pl');
    expect(mail.subject).toBe(subject);
    expect(mail.text).toContain(`${action}: ${payload.url}`);
    expect(mail.html).toContain(`href="${payload.url}"`);
  });

  it('falls back to Polish and escapes the name in the HTML part', () => {
    const mail = renderMail(
      'profileCompleted',
      { ...payload, accountName: '<b>Anna</b>' },
      'fr',
      'p@b.pl',
    );
    expect(mail.subject).toContain('Profil uzupełniony');
    expect(mail.html).not.toContain('<b>Anna</b>');
    expect(mail.html).toContain('&lt;b&gt;Anna&lt;/b&gt;');
  });
});

describe('sponsor changed e-mail', () => {
  const base = { personName: 'Anna Nowak', recommenderName: 'Jan Kowalski' };

  it.each([
    ['pl', 'Zmiana rekomendującego w dMb Global Projekt 2027'],
    ['de', 'Änderung des Sponsors in dMb Global Projekt 2027'],
    ['en', 'Change of sponsor in dMb Global Project 2027'],
  ])('is written in %s', (locale, subject) => {
    const mail = renderMail(
      'recommenderChanged',
      { ...base, variant: 'moved' },
      locale,
      'a@b.pl',
    );
    expect(mail.subject).toBe(subject);
    expect(mail.text).toContain('Jan Kowalski');
  });

  it('tells the moved person who the sponsor is and the sponsor who arrived', () => {
    const moved = renderMail(
      'recommenderChanged',
      { ...base, variant: 'moved' },
      'en',
      'a@b.pl',
    );
    const arrived = renderMail(
      'recommenderChanged',
      { ...base, variant: 'newRecommender' },
      'en',
      'j@b.pl',
    );
    expect(moved.text).toContain('Your sponsor');
    expect(moved.text).toContain('Jan Kowalski');
    expect(moved.text).not.toContain('Anna Nowak');
    expect(arrived.text).toContain('Anna Nowak is now in your downline');
  });

  it('falls back to Polish and escapes names in the HTML part', () => {
    const mail = renderMail(
      'recommenderChanged',
      {
        variant: 'newRecommender',
        personName: '<b>x</b>',
        recommenderName: 'y',
      },
      'fr',
      'a@b.pl',
    );
    expect(mail.subject).toContain('Zmiana rekomendującego');
    expect(mail.html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(mail.html).not.toContain('<b>x</b>');
  });
});

describe('promotion e-mail', () => {
  const payload = { url: 'https://app.example.com/accounts' };

  it.each([
    ['pl', 'Jesteś Platyną w dMb Global Projekt 2027', 'Przejdź do aplikacji'],
    ['de', 'Sie sind Platin in dMb Global Projekt 2027', 'Zur Anwendung'],
    [
      'en',
      'You are a Platinum in dMb Global Project 2027',
      'Open the application',
    ],
  ])('is written in %s', (locale, subject, action) => {
    const mail = renderMail('promoted', payload, locale, 'p@b.pl');
    expect(mail.subject).toBe(subject);
    expect(mail.text).toContain(`${action}: ${payload.url}`);
    expect(mail.html).toContain(`href="${payload.url}"`);
  });

  it('falls back to Polish for an unknown language', () => {
    expect(renderMail('promoted', payload, 'fr', 'p@b.pl').subject).toContain(
      'Platyną',
    );
  });
});

describe('organizational mailing e-mail', () => {
  const payload = {
    senderName: 'Jan Kowalski',
    content: {
      pl: {
        subject: 'Spotkanie',
        body: 'Pierwszy akapit.\n\nDrugi\nz łamaniem.',
      },
      en: { subject: 'Meeting', body: 'First paragraph.' },
    },
  };

  it('uses the version in the recipient language', () => {
    const mail = renderMail('orgMailing', payload, 'en', 'a@b.pl');
    expect(mail.subject).toBe('Meeting');
    expect(mail.text).toContain('First paragraph.');
    expect(mail.text).toContain('Message from: Jan Kowalski');
  });

  it('falls back to Polish when there is no version in the language', () => {
    for (const locale of ['de', 'fr']) {
      const mail = renderMail('orgMailing', payload, locale, 'a@b.pl');
      expect(mail.subject).toBe('Spotkanie');
    }
  });

  it('turns blank lines into paragraphs and keeps single line breaks', () => {
    const mail = renderMail('orgMailing', payload, 'pl', 'a@b.pl');
    expect(mail.html).toContain('<p>Pierwszy akapit.</p>');
    expect(mail.html).toContain('<p>Drugi<br>z łamaniem.</p>');
  });

  it('escapes what the sender typed, in the text and the footer', () => {
    const mail = renderMail(
      'orgMailing',
      {
        senderName: '<i>Jan</i>',
        content: {
          pl: { subject: 'x', body: '<script>alert(1)</script> & co' },
        },
      },
      'pl',
      'a@b.pl',
    );
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt; &amp; co',
    );
    expect(mail.html).toContain('&lt;i&gt;Jan&lt;/i&gt;');
  });
});

describe('account setup e-mail (decision 96)', () => {
  const payload = {
    url: 'https://app.example.com/setup/tok',
    expiresAt: '2026-12-15T12:00:00.000Z',
    senderName: 'Jan <Kowalski>',
  };

  it.each([
    ['pl', 'Twoje konto w dMb Global Projekt 2027', 'Ustaw hasło'],
    ['de', 'Ihr Konto bei dMb Global Projekt 2027', 'Passwort festlegen'],
    ['en', 'Your account in dMb Global Project 2027', 'Set password'],
  ])('is written in %s', (locale, subject, action) => {
    const mail = renderMail('accountSetup', payload, locale, 'a@b.pl');
    expect(mail.subject).toBe(subject);
    expect(mail.text).toContain(`${action}: ${payload.url}`);
    expect(mail.text).toContain('Jan <Kowalski>');
    expect(mail.html).toContain('Jan &lt;Kowalski&gt;');
    expect(mail.html).toContain(`href="${payload.url}"`);
  });

  it('leaves out the sender when they gave no name', () => {
    const { senderName: _, ...anonymous } = payload;
    const mail = renderMail('accountSetup', anonymous, 'pl', 'a@b.pl');
    expect(mail.text).not.toContain('Link wysyła');
  });
});

describe('e-mail verification e-mail', () => {
  const payload = { code: '048213', validMinutes: 10 };

  it.each([
    ['pl', 'Kod weryfikacyjny dMb Global: 048213', 'w ciągu 10 minut'],
    ['de', 'Bestätigungscode dMb Global: 048213', 'innerhalb von 10 Minuten'],
    ['en', 'dMb Global verification code: 048213', 'within 10 minutes'],
  ])(
    'is written in %s and says how long the code works',
    (locale, subject, limit) => {
      const mail = renderMail('emailVerification', payload, locale, 'a@b.pl');

      expect(mail.subject).toBe(subject);
      expect(mail.text).toContain('048 213');
      expect(mail.text).toContain(limit);
      expect(mail.html).toContain('048 213');
    },
  );
});

describe('two-factor authentication e-mails', () => {
  it.each(['pl', 'de', 'en'])('show the code in %s', (locale) => {
    const mail = renderMail(
      'secondFactorCode',
      { code: '048213', validMinutes: 10 },
      locale,
      'a@b.pl',
    );
    expect(mail.subject).toContain('048213');
    expect(mail.text).toContain('048 213');
    expect(mail.html).toContain('048 213');
  });

  it.each(['pl', 'de', 'en'])('say what changed, in %s', (locale) => {
    const subjects = (
      [
        'enabled',
        'disabled',
        'reset',
        'passkeyAdded',
        'passkeyRemoved',
        'totpAdded',
        'totpRemoved',
        'emailCodeOff',
        'emailCodeOn',
      ] as const
    ).map(
      (change) =>
        renderMail('secondFactorChanged', { change }, locale, 'a@b.pl').subject,
    );
    expect(new Set(subjects).size).toBe(9);
  });
});

describe('password reset e-mails', () => {
  const url = 'https://example.com/reset/abc';

  it.each(['pl', 'de', 'en'])('carry the link in %s', (locale) => {
    const mail = renderMail(
      'passwordReset',
      { url, validMinutes: 60 },
      locale,
      'a@b.pl',
    );
    expect(mail.text).toContain(url);
    expect(mail.html).toContain(url);
    expect(mail.text).toContain('60');
  });

  it.each(['pl', 'de', 'en'])('confirm the change in %s', (locale) => {
    const mail = renderMail('passwordChanged', {}, locale, 'a@b.pl');
    expect(mail.subject).toBeTruthy();
    expect(mail.text).not.toContain('http');
  });
});

describe('contact e-mail', () => {
  const link = 'https://app.example.com/confirm/abc';
  const mail = renderMail(
    'contactMessage',
    {
      subject: 'Cześć {firstName}',
      body: 'Witaj <b>{firstName}</b>\n\nPotwierdź:\n{link}',
      values: { firstName: 'Ala\n<script>', link },
    },
    'pl',
    'a@b.pl',
  );

  it('fills the placeholders and escapes everything', () => {
    expect(mail.subject).toBe('Cześć Ala <script>');
    expect(mail.text).toContain(link);
    expect(mail.html).toContain(`<a href="${link}">${link}</a>`);
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).not.toContain('<b>');
  });
});

describe('an edited wording (decision 146)', () => {
  const wording = {
    subject: 'Code {code}',
    body: 'Hi,\n\n{code}\n\nOpen here: {link} {name}\nFrom {name}',
  };

  it('replaces the text and keeps the warning under it', () => {
    const mail = renderMail(
      'emailVerification',
      { code: '048213', validMinutes: 15 },
      'en',
      'a@b.pl',
      { subject: 'Code {code}', body: 'Mine:\n\n{code}' },
    );
    expect(mail.subject).toBe('Code 048213');
    expect(mail.text).toContain('Mine:\n\n048 213\n\nIf you did not ask');
    expect(mail.html).toContain('letter-spacing:4px">048 213</p>');
  });

  it('never turns what a name contains into a link of its own', () => {
    const mail = renderMail(
      'accountSetup',
      {
        url: 'https://app/setup/t',
        expiresAt: '2027-01-08T10:00:00Z',
        senderName: '<b>{link}</b>',
      },
      'en',
      'a@b.pl',
      { ...wording, body: 'From {name}\nSet password: {link}' },
    );
    expect(mail.html).toContain('From &lt;b&gt;{link}&lt;/b&gt;');
    expect(mail.html).toContain(
      '<a href="https://app/setup/t">Set password</a>',
    );
  });
});
