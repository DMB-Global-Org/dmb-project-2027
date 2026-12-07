import {
  COUNTRY_GROUPS,
  DEFAULT_PARTNER_COUNTRY,
  configuredCountries,
  groupOf,
} from './partner-countries.js';

const POLAND_GROUP = [
  'PL',
  'SI',
  'SK',
  'HU',
  'RO',
  'HR',
  'BG',
  'CZ',
  'LV',
  'EE',
  'LT',
  'UA',
  'TR',
];

describe('partner countries (decision 92)', () => {
  it("Poland's SLOS/CLOS has exactly its 13 countries", () => {
    expect([...groupOf('PL')].sort((a, b) => a.localeCompare(b))).toEqual(
      [...POLAND_GROUP].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('every configured code is an ISO 3166-1 alpha-2 region', () => {
    const names = new Intl.DisplayNames(['en'], {
      type: 'region',
      fallback: 'none',
    });
    for (const code of configuredCountries()) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(names.of(code)).toBeTruthy();
    }
  });

  it('no country belongs to two groups', () => {
    const all = COUNTRY_GROUPS.flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it('a country of a group yields the whole group', () => {
    expect(groupOf('CZ')).toEqual(groupOf('PL'));
  });

  it('a country outside every group is a group of its own', () => {
    expect(groupOf('AT')).toEqual(['AT']);
    expect(configuredCountries()).not.toContain('DE');
  });

  it('the default country is configured', () => {
    expect(configuredCountries()).toContain(DEFAULT_PARTNER_COUNTRY);
  });
});
