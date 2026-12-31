import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { MailModule } from '../mail/mail.module.js';
import { CaretakerMoveService } from './caretaker-move.service.js';
import { ContactMailService } from './contact-mail.service.js';
import { ContactSettingsService } from './contact-settings.service.js';

/** The e-mails about contacts, also needed where an account registers. */
@Module({
  imports: [AuditModule, MailModule],
  providers: [ContactSettingsService, ContactMailService, CaretakerMoveService],
  exports: [ContactSettingsService, ContactMailService, CaretakerMoveService],
})
export class ContactNoticesModule {}
