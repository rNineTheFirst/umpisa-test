import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { RolesRepository } from './roles.repository.js';

@Module({
  imports: [DatabaseModule],
  providers: [RolesRepository],
  exports: [RolesRepository],
})
export class RolesModule {}
