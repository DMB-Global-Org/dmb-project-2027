import { deletionInDays } from './retention-rules.js';

const now = new Date('2027-03-31T12:00:00Z');
const entry = (daysOld: number, over: object = {}) => ({
  createdAt: new Date(now.getTime() - daysOld * 24 * 60 * 60 * 1000),
  confirmedAt: null,
  accountId: null,
  anonymizedAt: null,
  ...over,
});

describe('unconfirmed entries (decision 139)', () => {
  it('warns a week before the removal', () => {
    expect(deletionInDays(entry(22), now)).toBeNull();
    expect(deletionInDays(entry(23), now)).toBe(7);
    expect(deletionInDays(entry(29.5), now)).toBe(1);
    expect(deletionInDays(entry(31), now)).toBe(0);
  });

  it.each([{ confirmedAt: now }, { accountId: 'a' }, { anonymizedAt: now }])(
    'leaves alone %o',
    (over) => {
      expect(deletionInDays(entry(29, over), now)).toBeNull();
    },
  );
});
