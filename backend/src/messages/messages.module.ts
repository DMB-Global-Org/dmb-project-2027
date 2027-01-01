import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { ContactNoticesModule } from '../contacts/contact-notices.module.js';
import { MailModule } from '../mail/mail.module.js';
import { MessageTextsResolver } from './message-texts.resolver.js';
import { MessageTextsService } from './message-texts.service.js';

/** The wording of the application's e-mails (decision 146). */
@Module({
  imports: [AuditModule, ContactNoticesModule, MailModule],
  providers: [MessageTextsService, MessageTextsResolver],
})
export class MessagesModule {}
