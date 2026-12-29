import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { PasswordResetResolver } from './password-reset.resolver.js';
import { PasswordResetService } from './password-reset.service.js';

@Module({
  imports: [AuthModule, AuditModule, MailModule],
  providers: [PasswordResetService, PasswordResetResolver],
})
export class PasswordResetModule {}
