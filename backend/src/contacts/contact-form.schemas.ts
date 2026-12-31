import { z } from 'zod';
import { email, normalizedPhone } from '../common/field-schemas.js';
import { SUPPORTED_LOCALES } from '../common/locales.js';

const name = z.string().trim().min(1).max(100);

/** What a person fills in themselves (decisions 136 and 138). */
export const contactFormSchema = z.object({
  code: z.string().min(1).max(100),
  firstName: name,
  lastName: name,
  email,
  phone: normalizedPhone,
  locale: z.enum(SUPPORTED_LOCALES),
  // Both are conditions of registering at all.
  ageConfirmed: z.literal(true),
  accepted: z.literal(true),
  marketingEmail: z.boolean(),
  marketingPartner: z.boolean(),
  /** The versions shown, so a consent never points at unseen wording. */
  textIds: z.array(z.uuid()).max(10),
});
export type ContactFormData = z.infer<typeof contactFormSchema>;

export const guestFormSchema = contactFormSchema.omit({ code: true });
export type GuestFormData = z.infer<typeof guestFormSchema>;
