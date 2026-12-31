import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { ContactNoticesModule } from '../contacts/contact-notices.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { EmailVerificationModule } from '../email-verification/email-verification.module.js';
import { MailModule } from '../mail/mail.module.js';
import { OrgModule } from '../org/org.module.js';
import { StructureModule } from '../structure/structure.module.js';
import { InvitationsResolver } from './invitations.resolver.js';
import { InvitationsService } from './invitations.service.js';
import { RegistrationResolver } from './registration.resolver.js';
import { RegistrationService } from './registration.service.js';

@Module({
  imports: [
    AuthModule,
    AuditModule,
    ContactNoticesModule,
    EmailVerificationModule,
    MailModule,
    OrgModule,
    StructureModule,
  ],
  providers: [
    InvitationsService,
    RegistrationService,
    InvitationsResolver,
    RegistrationResolver,
  ],
  exports: [InvitationsService],
})
export class InvitationsModule {}
