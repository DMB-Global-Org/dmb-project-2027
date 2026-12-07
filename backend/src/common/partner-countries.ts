/**
 * Countries that may issue a Partner number (decision 92). Amway joins some
 * countries into one market, a Single / Consolidated Line of Sponsorship
 * (SLOS/CLOS): a Partner may sponsor people from any country of their group.
 * An organization belongs to the group of its root Platinum's country, and
 * every account in it has a number from that group.
 *
 * Codes are ISO 3166-1 alpha-2; the interface names them with
 * `Intl.DisplayNames`. A new group (e.g. DE + FR) is one more entry here; a
 * country outside every SLOS/CLOS (e.g. AT) is a group of its own.
 */
export const COUNTRY_GROUPS: readonly (readonly string[])[] = [
  // Poland's SLOS/CLOS.
  [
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
  ],
];

export const DEFAULT_PARTNER_COUNTRY = 'PL';

/** Every configured country: what a Platinum link (a new organization) accepts. */
export function configuredCountries(): string[] {
  return COUNTRY_GROUPS.flat();
}

/**
 * The countries of the group `country` belongs to. A country outside every
 * configured group is a group of its own, so old data keeps working.
 */
export function groupOf(country: string): string[] {
  const group = COUNTRY_GROUPS.find((g) => g.includes(country));
  return group ? [...group] : [country];
}
