import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AuthController } from './auth.controller.js';
import { MysqlSessionStore } from './mysql-session.store.js';
import { SessionAuthProvider } from './session-auth.provider.js';
import { UsersRepository } from './users.repository.js';

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController],
  providers: [UsersRepository, MysqlSessionStore, SessionAuthProvider],
  exports: [UsersRepository],
})
export class AuthModule {}
