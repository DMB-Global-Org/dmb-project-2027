import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrgModule } from '../org/org.module.js';
import { StructureModule } from '../structure/structure.module.js';
import { AccountSetupService } from './account-setup.service.js';
import { ImportResolver } from './import.resolver.js';
import { ImportService } from './import.service.js';
import { WaitingService } from './waiting.service.js';

/** Import of an Amway structure export and the link to set a password (decision 96). */
@Module({
  imports: [AuthModule, AuditModule, OrgModule, StructureModule],
  providers: [
    ImportService,
    AccountSetupService,
    WaitingService,
    ImportResolver,
  ],
})
export class ImportModule {}
