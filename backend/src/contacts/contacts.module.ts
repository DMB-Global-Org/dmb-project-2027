import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { InvitationsModule } from '../invitations/invitations.module.js';
import { OrgModule } from '../org/org.module.js';
import { ContactFormResolver } from './contact-form.resolver.js';
import { ContactFormService } from './contact-form.service.js';
import { FormThrottle } from './form-throttle.js';
import { ContactSettingsResolver } from './contact-settings.resolver.js';
import { ContactSettingsService } from './contact-settings.service.js';
import { ContactsResolver } from './contacts.resolver.js';
import { ContactsService } from './contacts.service.js';

/** Contacts and customers (decisions 134-150). */
@Module({
  imports: [AuthModule, AuditModule, InvitationsModule, OrgModule],
  providers: [
    ContactSettingsService,
    ContactSettingsResolver,
    ContactsService,
    ContactsResolver,
    ContactFormService,
    ContactFormResolver,
    FormThrottle,
  ],
  exports: [ContactSettingsService, ContactFormService, FormThrottle],
})
export class ContactsModule {}
