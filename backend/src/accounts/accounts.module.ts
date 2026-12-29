import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { MfaModule } from '../mfa/mfa.module.js';
import { OrgModule } from '../org/org.module.js';
import { StructureModule } from '../structure/structure.module.js';
import { AccountsResolver } from './accounts.resolver.js';
import { AccountsService } from './accounts.service.js';
import { PromotionService } from './promotion.service.js';

@Module({
  imports: [AuthModule, AuditModule, MailModule, OrgModule, StructureModule, MfaModule],
  providers: [AccountsService, AccountsResolver, PromotionService],
})
export class AccountsModule {}
