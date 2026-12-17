import {
  countryCode,
  parseAmwayExport,
  parseCsv,
  parsePhone,
  splitName,
} from './amway-csv.js';

// A made-up export in the Amway format (no real people): BOM, two lines of its
// own, the header, apostrophes before values, more columns than are read.
const HEADER =
  '"Poziom PA","Numer PA osoby rekomendującej","Numer PA","Kraj","Nazwisko","Data rejestracji biznesu","Telefon","E-mail","Adres","Data odnowienia"';
const line = (cells: string[]) => cells.map((c) => `"${c}"`).join(',');
const exportOf = (...rows: string[][]) =>
  [
    '﻿"Amway","POUFNE – raport testowy"',
    '"Okres przyznania premii","202612"',
    HEADER,
    ...rows.map(line),
  ].join('\r\n') + '\r\n';

const row = (over: Partial<Record<string, string>> = {}) => [
  over.level ?? '1',
  over.sponsor ?? "'1000001",
  over.number ?? "'2000001",
  over.country ?? "'Polska",
  over.name ?? "'NOWAK-KOWALSKA, ANNA MARIA",
  "'01 stycznia 2020",
  over.phone ?? "'Główny: +48 600 100 200",
  over.email ?? "'Anna@Example.test",
  "'ul. Testowa 1, 00-001 Miasto",
  "'31 grudnia 2027",
];

describe('parseAmwayExport', () => {
  it('reads the columns the application stores', () => {
    const [anna] = parseAmwayExport(exportOf(row()));
    expect(anna).toEqual({
      line: 4,
      partnerNumber: '2000001',
      parent: null,
      sponsorNumber: '1000001',
      country: 'PL',
      countryName: 'Polska',
      firstName: 'Anna Maria',
      lastName: 'Nowak-Kowalska',
      phone: '+48600100200',
      email: 'anna@example.test',
      problems: [],
    });
  });

  it('never keeps the address or the dates', () => {
    const [anna] = parseAmwayExport(exportOf(row()));
    expect(JSON.stringify(anna)).not.toMatch(/Testowa|2020|2027/);
  });

  it('recognizes other countries and marks unknown ones', () => {
    const rows = parseAmwayExport(
      exportOf(
        row({ number: "'2000002", country: "'Niemcy" }),
        row({ level: '2', number: "'2000003", country: "'Czechy" }),
        row({ level: '2', number: "'2000004", country: "'Atlantyda" }),
      ),
    );
    expect(rows.map((r) => r.country)).toEqual(['DE', 'CZ', null]);
    expect(rows[2]!.problems).toEqual(['country']);
  });

  it('marks a missing e-mail or a bad number, and drops a bad phone', () => {
    const [noMail, badNumber] = parseAmwayExport(
      exportOf(
        row({ email: "'", phone: "'Główny: brak" }),
        row({ level: '2', number: "'12AB" }),
      ),
    );
    expect(noMail!.problems).toEqual(['email']);
    expect(noMail!.phone).toBeNull();
    expect(badNumber!.problems).toEqual(['partner_number']);
  });

  describe('the sponsor from the level (decision 109)', () => {
    const person = (level: string, n: number, sponsor = "'") =>
      row({ level, number: `'${n}`, sponsor });
    const sponsors = (...rows: string[][]) =>
      parseAmwayExport(exportOf(...rows)).map((r) => r.sponsorNumber);

    it('is the nearest row above with a level lower by one', () => {
      expect(
        sponsors(
          person('1', 2000001, "'1000001"),
          person('2', 2000002),
          person('2', 2000003),
          person('3', 2000004),
          person('4', 2000005),
          person('5', 2000006),
          person('3', 2000007),
          person('4', 2000008),
          person('2', 2000009),
          person('3', 2000010),
        ),
      ).toEqual([
        '1000001',
        '2000001',
        '2000001',
        '2000003',
        '2000004',
        '2000005',
        '2000003',
        '2000007',
        '2000001',
        '2000009',
      ]);
    });

    it('ignores the sponsor column below the first row', () => {
      expect(
        sponsors(
          person('1', 2000001, "'1000001"),
          person('2', 2000002, "'9999999"),
        ),
      ).toEqual(['1000001', '2000001']);
    });

    it('counts from the level of the first row', () => {
      expect(sponsors(person('3', 2000001), person('4', 2000002))).toEqual([
        null,
        '2000001',
      ]);
    });

    it.each([
      ['a skipped level', ['1', '2', '4'], '6'],
      ['a missing level', ['1', ''], '5'],
      ['a level that is not a number', ['1', 'x'], '5'],
      ['a second top row', ['1', '2', '1'], '6'],
      ['a row above the first one', ['2', '1'], '5'],
      ['no level in the first row', [''], '4'],
    ])('refuses the file with %s', (_, levels, line) => {
      const text = exportOf(...levels.map((l, i) => person(l, 2000001 + i)));
      expect(() => parseAmwayExport(text)).toThrow(
        expect.objectContaining({
          extensions: { code: 'IMPORT_LEVELS_INVALID', line },
        }),
      );
    });

    it('refuses a file without the level column', () => {
      const text = exportOf(row()).replace('"Poziom PA"', '"Cokolwiek"');
      expect(() => parseAmwayExport(text)).toThrow('IMPORT_FILE_INVALID');
    });
  });

  it('skips empty lines and accepts a semicolon export', () => {
    const text = exportOf(row()).replaceAll('","', '";"') + '\r\n\r\n';
    expect(parseAmwayExport(text)).toHaveLength(1);
  });

  it('refuses a file without the needed columns', () => {
    expect(() => parseAmwayExport('"a","b"\n"1","2"\n')).toThrow(
      'IMPORT_FILE_INVALID',
    );
    expect(() =>
      parseAmwayExport('"Numer PA","Kraj"\n"\'2000001","Polska"\n'),
    ).toThrow('IMPORT_FILE_INVALID');
  });

  it('reads an English export (made-up people)', () => {
    const header =
      '"ABO Level","Sponsor ABO Number","ABO Number","Country","Name","Entry Date","Phone","Email"';
    const text =
      [
        '\uFEFF"Amway","CONFIDENTIAL - test report"',
        '"Bonus Period","202612"',
        header,
        line([
          '1',
          "'1000001",
          "'2000001",
          "'Czechia",
          "'NOVAK, JANA",
          "'25 March 1994",
          "'Primary: +420 601 234 567",
          "'Jana@Example.test",
        ]),
        line([
          '2',
          "'2000001",
          "'2000002",
          "'Poland",
          "'KOWAL, ADAM",
          "'01 May 2020",
          "'Primary: +48 600 100 200",
          "'adam@example.test",
        ]),
        line([
          '2',
          "'2000001",
          "'2000003",
          "'Austria",
          "'MAYER, ANNA",
          "'01 May 2020",
          "'Primary: +43 660 123456",
          "'anna@example.test",
        ]),
      ].join('\r\n') + '\r\n';
    const rows = parseAmwayExport(text);
    expect(rows.map((r) => r.country)).toEqual(['CZ', 'PL', 'AT']);
    expect(rows[0]).toMatchObject({
      partnerNumber: '2000001',
      sponsorNumber: '1000001',
      firstName: 'Jana',
      lastName: 'Novak',
      phone: '+420601234567',
      email: 'jana@example.test',
      problems: [],
    });
  });

  it('refuses an export in another language and a file mixing languages', () => {
    expect(() =>
      parseAmwayExport('"ABO-Nr.","Land"\n"\'2000001","Polen"\n'),
    ).toThrow('IMPORT_FILE_INVALID');
    expect(() =>
      parseAmwayExport(
        '"ABO Number","Sponsor ABO Number","Kraj","Name","Phone","Email"\n"\'1","\'2","Polska","A","","a@b.test"\n',
      ),
    ).toThrow('IMPORT_FILE_INVALID');
  });

  it('refuses a file over the limits', () => {
    expect(() => parseAmwayExport('x'.repeat(1_000_001))).toThrow(
      'IMPORT_TOO_LARGE',
    );
    const many = Array.from({ length: 2001 }, (_, i) =>
      row({ level: i === 0 ? '1' : '2', number: `'${3000000 + i}` }),
    );
    expect(() => parseAmwayExport(exportOf(...many))).toThrow(
      'IMPORT_TOO_LARGE',
    );
  });
});

describe('helpers', () => {
  it('splits and capitalizes names written in upper case only', () => {
    expect(splitName('STACHÓW, SYLWIA')).toEqual({
      firstName: 'Sylwia',
      lastName: 'Stachów',
    });
    expect(splitName('Teliński, Błażej')).toEqual({
      firstName: 'Błażej',
      lastName: 'Teliński',
    });
    expect(splitName('MCDONALD')).toEqual({
      firstName: null,
      lastName: 'Mcdonald',
    });
  });

  it('takes the first phone number and drops its label', () => {
    expect(parsePhone('Główny: +48 600 100 200; Dom: 22 100 20 30')).toBe(
      '+48600100200',
    );
    expect(parsePhone('+48 (22) 100-20-30')).toBe('+48221002030');
    expect(parsePhone('')).toBeNull();
  });

  it('maps country names in Polish, German and English', () => {
    expect(countryCode('Polska')).toBe('PL');
    expect(countryCode('Deutschland')).toBe('DE');
    expect(countryCode('Slovakia')).toBe('SK');
    expect(countryCode('pl')).toBe('PL');
    expect(countryCode('')).toBeNull();
  });

  it('parses quoted fields with delimiters, quotes and line breaks', () => {
    expect(parseCsv('"a,b","say ""hi""","x\ny"\n1,2,3', ',')).toEqual([
      ['a,b', 'say "hi"', 'x\ny'],
      ['1', '2', '3'],
    ]);
  });
});
