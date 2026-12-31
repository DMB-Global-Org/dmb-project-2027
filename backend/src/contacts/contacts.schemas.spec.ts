import { describe, expect, it } from 'vitest';
import { contactEventSchema, today } from './contacts.schemas.js';

const event = (over: object = {}) => ({
  kind: 'POM',
  happenedOn: '2026-05-01',
  ...over,
});

describe('contactEventSchema', () => {
  it('takes what took place, today included', () => {
    expect(contactEventSchema.safeParse(event()).success).toBe(true);
    expect(
      contactEventSchema.safeParse(event({ happenedOn: today() })).success,
    ).toBe(true);
  });

  it.each(['2999-01-01', '1999-12-31', '2026-02-30', 'yesterday'])(
    'refuses the date %s',
    (happenedOn) => {
      expect(contactEventSchema.safeParse(event({ happenedOn })).success).toBe(
        false,
      );
    },
  );

  it('keeps the test consent for QMRA only', () => {
    expect(
      contactEventSchema.parse(event({ testConsent: true })).testConsent,
    ).toBe(false);
    expect(
      contactEventSchema.parse(event({ kind: 'QMRA', testConsent: true }))
        .testConsent,
    ).toBe(true);
  });

  it('counts the day in Warsaw', () => {
    expect(today(new Date('2026-01-01T23:30:00Z'))).toBe('2026-01-02');
  });
});
