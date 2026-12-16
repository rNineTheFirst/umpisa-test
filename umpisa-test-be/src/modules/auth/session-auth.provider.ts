import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import type { AuthUser } from './auth-user.js';
import { UsersRepository } from './users.repository.js';

/** Logs requests in from the session cookie. */
@Injectable()
export class SessionAuthProvider extends SessionCookieProvider<AuthUser> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  /** `null` for a missing or DELETED user, which ends the session. */
  async validate(session: SessionRecord) {
    const user = await this.users.findById(Number(session.userId));
    return user && user.user_status !== 'DELETED' ? user : null;
  }
}
