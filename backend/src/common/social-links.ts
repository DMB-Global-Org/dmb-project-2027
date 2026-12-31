import { z } from 'zod';

/** Profiles a Partner or a contact may link to (decision 159). */
export const SOCIAL_HOSTS = {
  tiktok: ['tiktok.com'],
  x: ['x.com', 'twitter.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com', 'fb.com'],
  linkedin: ['linkedin.com'],
} as const;

export type SocialPlatform = keyof typeof SOCIAL_HOSTS;
export type SocialLinks = Partial<Record<SocialPlatform, string>>;

const MAX_LENGTH = 300;

/** The address as stored (always https), or null when it is not one of `hosts`. */
function profileUrl(value: string, hosts: readonly string[]): string | null {
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value)
    ? value
    : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;
  const known = hosts.some(
    (h) => url.hostname === h || url.hostname.endsWith(`.${h}`),
  );
  if (!known) return null;
  url.protocol = 'https:';
  return url.href;
}

const link = (hosts: readonly string[]) =>
  z
    .string()
    .trim()
    .max(MAX_LENGTH)
    .nullish()
    .transform((value, ctx) => {
      if (!value) return undefined;
      const url = profileUrl(value, hosts);
      if (url === null) {
        ctx.addIssue({ code: 'custom', message: 'social_link' });
        return z.NEVER;
      }
      return url;
    });

/** The whole set as sent: an empty field removes the link. */
export const socialLinksSchema = z
  .object({
    tiktok: link(SOCIAL_HOSTS.tiktok),
    x: link(SOCIAL_HOSTS.x),
    instagram: link(SOCIAL_HOSTS.instagram),
    facebook: link(SOCIAL_HOSTS.facebook),
    linkedin: link(SOCIAL_HOSTS.linkedin),
  })
  .transform(
    (links): SocialLinks =>
      Object.fromEntries(Object.entries(links).filter(([, url]) => url)),
  );
