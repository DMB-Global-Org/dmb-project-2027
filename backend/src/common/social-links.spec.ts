import { describe, expect, it } from 'vitest';
import { socialLinksSchema } from './social-links.js';

describe('socialLinksSchema', () => {
  it('adds https and drops empty fields', () => {
    expect(
      socialLinksSchema.parse({
        tiktok: ' www.tiktok.com/@anna ',
        x: 'http://twitter.com/anna',
        instagram: '',
        facebook: null,
      }),
    ).toEqual({
      tiktok: 'https://www.tiktok.com/@anna',
      x: 'https://twitter.com/anna',
    });
  });

  it.each([
    'javascript:alert(1)',
    'https://example.com/anna',
    'https://instagram.com.evil.example/anna',
    'https://user@instagram.com/anna',
    'anna',
  ])('refuses %s', (instagram) => {
    const result = socialLinksSchema.safeParse({ instagram });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['instagram']);
  });
});
