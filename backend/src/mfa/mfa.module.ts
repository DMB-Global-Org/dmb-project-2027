import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { MfaResolver } from './mfa.resolver.js';
import { MfaService } from './mfa.service.js';
import { PasskeyService } from './passkey.service.js';
import { TotpService } from './totp.service.js';

@Module({
  imports: [AuthModule, AuditModule, MailModule],
  providers: [MfaService, PasskeyService, TotpService, MfaResolver],
  exports: [MfaService, PasskeyService],
})
export class MfaModule {}
