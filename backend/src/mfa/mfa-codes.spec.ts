import {
  hashEmailCode,
  hashRecoveryCode,
  isEmailCode,
  newEmailCode,
  newRecoveryCode,
} from './mfa-codes.js';

describe('second-factor codes', () => {
  it('makes a six-digit e-mail code', () => {
    for (let i = 0; i < 100; i++) expect(newEmailCode()).toMatch(/^\d{6}$/);
  });

  it('ties an e-mail code to its challenge', () => {
    expect(hashEmailCode('a', '123456')).not.toBe(hashEmailCode('b', '123456'));
  });

  it('makes recovery codes without look-alike characters', () => {
    for (let i = 0; i < 100; i++) {
      const code = newRecoveryCode();
      expect(code).toMatch(/^[a-hj-km-np-z2-9]{5}-[a-hj-km-np-z2-9]{5}$/);
      expect(isEmailCode(code)).toBe(false);
    }
  });

  it('accepts a recovery code typed without the dash or in capitals', () => {
    expect(hashRecoveryCode(' ABCDE FGHJK ')).toBe(
      hashRecoveryCode('abcde-fghjk'),
    );
  });
});
