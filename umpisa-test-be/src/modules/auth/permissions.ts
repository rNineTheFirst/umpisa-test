import { ForbiddenException } from '@nestjs/common';
import type { AuthUser, Role } from './auth-user.js';
import type { RoleLevels } from '../roles/roles.repository.js';

/** TEMP accounts can only change their password (they browse like a logged-out user). */
export function assertNotTemp(user: AuthUser) {
  if (user.user_status === 'TEMP') {
    throw new ForbiddenException('Change your temporary password first');
  }
}

/** The user's role is `minimum` or above it, by the roles table's levels. */
export function hasRoleAtLeast(levels: RoleLevels, role: Role, minimum: Role) {
  return levels[role] >= levels[minimum];
}
