import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { InvitationsModule } from '../invitations/invitations.module.js';
import { MailModule } from '../mail/mail.module.js';
import { OrgModule } from '../org/org.module.js';
import { StructureModule } from '../structure/structure.module.js';
import { CaretakerChangeResolver } from './caretaker-change.resolver.js';
import { CaretakerChangeService } from './caretaker-change.service.js';
import { ContactMessageResolver } from './contact-message.resolver.js';
import { SelfServiceResolver } from './self-service.resolver.js';
import { SelfService } from './self-service.service.js';
import { ContactRetentionService } from './contact-retention.service.js';
import { ContactFormResolver } from './contact-form.resolver.js';
import { ContactFormService } from './contact-form.service.js';
import { FormThrottle } from './form-throttle.js';
import { ContactSettingsResolver } from './contact-settings.resolver.js';
import { ContactHandoverResolver } from './contact-handover.resolver.js';
import { ContactHandoverService } from './contact-handover.service.js';
import { ContactNoticesModule } from './contact-notices.module.js';
import { ContactsResolver } from './contacts.resolver.js';
import { ContactsService } from './contacts.service.js';

/** Contacts and customers (decisions 134-150). */
@Module({
  imports: [
    AuthModule,
    AuditModule,
    InvitationsModule,
    MailModule,
    OrgModule,
    ContactNoticesModule,
    StructureModule,
  ],
  providers: [
    ContactSettingsResolver,
    ContactsService,
    ContactsResolver,
    ContactFormService,
    ContactFormResolver,
    FormThrottle,
    CaretakerChangeService,
    CaretakerChangeResolver,
    ContactHandoverService,
    ContactHandoverResolver,
    ContactMessageResolver,
    SelfService,
    SelfServiceResolver,
    ContactRetentionService,
  ],
  exports: [ContactNoticesModule, ContactFormService, FormThrottle],
})
export class ContactsModule {}
