import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { EmailVerificationService } from './email-verification.service.js';

/** Six-digit codes that prove an e-mail address (decision 116). */
@Module({
  imports: [MailModule],
  providers: [EmailVerificationService],
  exports: [EmailVerificationService],
})
export class EmailVerificationModule {}
