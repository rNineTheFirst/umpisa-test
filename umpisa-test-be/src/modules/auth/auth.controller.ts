import { Body, Controller, Get, HttpCode, Inject, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CurrentUser, PasswordHasher, Public, SignInService } from '@nestjs/authentication';
import { AuditRepository } from '../audit/audit.repository.js';
import { DB_POOL, DbPool } from '../database/database.module.js';
import type { AuthUser } from './auth-user.js';
import { LoginDto } from './dto/login.dto.js';
import { UsersRepository } from './users.repository.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly signInService: SignInService,
    private readonly audit: AuditRepository,
    @Inject(DB_POOL) private readonly db: DbPool,
  ) {}

  /** POST /api/auth/login: at most 10 attempts a minute per IP (429 after). */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto) {
    const found = await this.users.findCredentialsByUsername(body.username);
    // verify() also runs for an unknown username, so the response time doesn't reveal which exist.
    const valid = await this.passwordHasher.verify(body.password, found?.password);
    if (!valid || !found || found.user_status === 'DELETED') {
      // Logged with no actor, whether or not the username exists.
      await this.audit.log({
        actor: null,
        action: 'auth.login_failed',
        details: { username: body.username },
      });
      throw new UnauthorizedException('Invalid username or password');
    }

    // The session and its audit entry are saved together.
    await this.db.transaction(async () => {
      await this.signInService.signIn(String(found.id), { method: 'password' });
      await this.audit.log({
        actor: { id: found.id, role: found.role },
        action: 'auth.login',
        targetId: found.id,
      });
    });
    return {
      id: found.id,
      username: found.username,
      role: found.role,
      user_status: found.user_status,
    };
  }

  /** POST /api/auth/logout: ends this browser's session and clears its cookie. */
  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthUser) {
    await this.db.transaction(async () => {
      await this.signInService.signOut();
      await this.audit.log({
        actor: { id: user.id, role: user.role },
        action: 'auth.logout',
        targetId: user.id,
      });
    });
  }

  /** GET /api/auth/me */
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return {
      id: user.id,
      username: user.username,
      role: user.role,
      user_status: user.user_status,
      f_name: user.f_name,
      m_name: user.m_name,
      l_name: user.l_name,
      name_format: user.name_format,
      bio: user.bio,
      is_private: user.is_private,
      has_avatar: user.has_avatar,
      has_cover: user.has_cover,
    };
  }
}
