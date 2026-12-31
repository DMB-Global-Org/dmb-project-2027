import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { ContactsModule } from '../contacts/contacts.module.js';
import { MfaModule } from '../mfa/mfa.module.js';
import { GuestResolver } from './guest.resolver.js';
import { GuestService } from './guest.service.js';

/** The Partner's phone handed to a guest (decision 136). */
@Module({
  imports: [AuthModule, AuditModule, ContactsModule, MfaModule],
  providers: [GuestService, GuestResolver],
})
export class GuestModule {}
