import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { RolesModule } from '../roles/roles.module.js';
import { AuthController } from './auth.controller.js';
import { MysqlSessionStore } from './mysql-session.store.js';
import { SessionAuthProvider } from './session-auth.provider.js';
import { UsersRepository } from './users.repository.js';

@Module({
  imports: [DatabaseModule, AuditModule, RolesModule],
  controllers: [AuthController],
  providers: [UsersRepository, MysqlSessionStore, SessionAuthProvider],
  // Re-exported so the account and users modules get them with AuthModule.
  exports: [UsersRepository, AuditModule, RolesModule, DatabaseModule],
})
export class AuthModule {}
