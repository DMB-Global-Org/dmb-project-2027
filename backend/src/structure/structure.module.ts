import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { PlacementService } from './placement.service.js';
import { RelationLoader } from './relation-loader.js';

@Module({
  imports: [AuditModule],
  providers: [RelationLoader, PlacementService],
  exports: [RelationLoader, PlacementService],
})
export class StructureModule {}
