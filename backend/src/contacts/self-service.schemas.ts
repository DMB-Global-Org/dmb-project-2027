import { z } from 'zod';
import { email, normalizedPhone } from '../common/field-schemas.js';
import { SUPPORTED_LOCALES } from '../common/locales.js';

export const myDataSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  // A quick entry has neither a last name nor, sometimes, a phone.
  lastName: z.string().trim().max(100),
  email,
  phone: z.union([z.literal(''), normalizedPhone]),
  locale: z.enum(SUPPORTED_LOCALES),
});
export type MyDataValues = z.infer<typeof myDataSchema>;
