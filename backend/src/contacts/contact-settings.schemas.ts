import { z } from 'zod';
import { email, phone, stripNulls } from '../common/field-schemas.js';
import { SUPPORTED_LOCALES, type Locale } from '../common/locales.js';
import { CONSENT_TEXT_KINDS } from '../db/schema/contacts.js';

const line = z.string().trim().min(1).max(200);

/** The company that controls the data of contacts (decision 145). */
export const dataControllerSchema = z.preprocess(
  stripNulls,
  z.object({
    name: line,
    street: line,
    postalCode: z.string().trim().min(1).max(20),
    city: line,
    country: line,
    registryNumber: line,
    email,
    phone: z.union([phone, z.literal('')]).default(''),
  }),
);
export type DataController = z.infer<typeof dataControllerSchema>;

export const consentTextKindSchema = z.enum(CONSENT_TEXT_KINDS);

const text = z.string().trim().min(1).max(50_000);

/** A version is complete in every language, or it is not published. */
export const consentContentSchema = z.object(
  Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l, text])) as Record<
    Locale,
    typeof text
  >,
);

export const interestNameSchema = z.string().trim().min(1).max(100);
