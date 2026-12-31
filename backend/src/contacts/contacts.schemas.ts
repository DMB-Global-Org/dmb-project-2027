import { z } from 'zod';
import {
  email,
  normalizedPhone,
  partnerCountry,
  stripNulls,
} from '../common/field-schemas.js';
import { configuredCountries } from '../common/partner-countries.js';
import { SUPPORTED_LOCALES } from '../common/locales.js';
import { CONTACT_EVENT_KINDS } from '../db/schema/contacts.js';
import { socialLinksSchema } from '../common/social-links.js';

const name = z.string().trim().min(1).max(100);
/** An empty field means "none". */
const optional = <T extends z.ZodType>(schema: T) =>
  z
    .preprocess((v) => (v === '' ? undefined : v), schema.optional())
    .transform((v) => v ?? null);

/** A quick entry and the person card: first name, and e-mail or phone (137). */
export const contactSchema = z.preprocess(
  stripNulls,
  z
    .object({
      firstName: name,
      lastName: optional(name),
      email: optional(email),
      phone: optional(normalizedPhone),
      locale: z.enum(SUPPORTED_LOCALES),
      // PARTNER comes from joining the structure, not from this form.
      stage: z.enum(['CONTACT', 'CUSTOMER']).default('CONTACT'),
      amwayCustomerNumber: optional(z.string().trim().max(30)),
      // Amway customers are on the SLOS list for now (decision 151).
      amwayCustomerCountry: optional(
        partnerCountry.refine((c) => configuredCountries().includes(c)),
      ),
      // Not sent: kept as it is.
      socialLinks: socialLinksSchema.optional(),
      interestIds: z.array(z.uuid()).max(100).default([]),
      confirmPhone: z.boolean().default(false),
    })
    .refine((v) => v.email !== null || v.phone !== null, {
      path: ['email'],
      message: 'email_or_phone',
    })
    // Nobody registers with Amway without an e-mail (decision 155).
    .refine((v) => v.amwayCustomerNumber === null || v.email !== null, {
      path: ['email'],
      message: 'needed_with_number',
    })
    .refine(
      (v) => v.amwayCustomerNumber === null || v.amwayCustomerCountry !== null,
      { path: ['amwayCustomerCountry'], message: 'needed_with_number' },
    ),
);
export type ContactData = z.infer<typeof contactSchema>;

/** Today where the meetings happen, as YYYY-MM-DD. */
export const today = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(now);

/** Only what took place is recorded (decision 160). */
export const contactEventSchema = z.preprocess(
  stripNulls,
  z
    .object({
      kind: z.enum(CONTACT_EVENT_KINDS),
      happenedOn: z.iso.date().refine((d) => d >= '2000-01-01' && d <= today()),
      testConsent: z.boolean().default(false),
    })
    // The consent belongs to the test alone.
    .transform((v) => ({
      ...v,
      testConsent: v.kind === 'QMRA' && v.testConsent,
    })),
);
export type ContactEventData = z.infer<typeof contactEventSchema>;
