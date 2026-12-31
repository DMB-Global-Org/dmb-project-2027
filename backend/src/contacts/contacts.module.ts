import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { ContactSettingsResolver } from './contact-settings.resolver.js';
import { ContactSettingsService } from './contact-settings.service.js';

/** Contacts and customers (decisions 134-150). */
@Module({
  imports: [AuthModule, AuditModule],
  providers: [ContactSettingsService, ContactSettingsResolver],
  exports: [ContactSettingsService],
})
export class ContactsModule {}
