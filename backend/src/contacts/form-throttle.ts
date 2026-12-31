import { Injectable } from '@nestjs/common';
import { LoginThrottle } from '../auth/login-throttle.js';

/**
 * Submissions of the public form in a 15-minute window. Generous per address:
 * at a meeting many phones share one network.
 */
export const FORM_LIMITS = { perIp: 30, perLink: 100 } as const;

/** The login counter with its own numbers: here every submission counts. */
@Injectable()
export class FormThrottle extends LoginThrottle {}
