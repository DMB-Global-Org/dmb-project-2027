import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { MfaResolver } from './mfa.resolver.js';
import { MfaService } from './mfa.service.js';

@Module({
  imports: [AuthModule, AuditModule, MailModule],
  providers: [MfaService, MfaResolver],
  exports: [MfaService],
})
export class MfaModule {}
