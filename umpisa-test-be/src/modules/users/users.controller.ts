import {
  Controller,
  Get,
  NotFoundException,
  Param,
  StreamableFile,
  UnauthorizedException,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { isRootAccount, type AuthUser, type UserStatus } from '../auth/auth-user.js';
import { UsersRepository, type MediaKind } from '../auth/users.repository.js';
import { displayName } from './display-name.js';

/**
 * Profiles. Open to logged-out visitors: anyone can see a public profile; a
 * private one needs a logged-in user (401 otherwise). The root account is
 * always private. Unknown and DELETED users are 404.
 */
@Controller('users')
@Authenticate({ optional: true })
export class UsersController {
  constructor(private readonly users: UsersRepository) {}

  /** GET /api/users/:username */
  @Get(':username')
  async profile(@Param('username') username: string, @CurrentUser() viewer: AuthUser | null) {
    const row = await this.users.findProfileByUsername(username);
    assertVisible(row, viewer);
    return {
      id: row.id,
      username: row.username,
      displayName: displayName(row, row.name_format),
      role: row.role,
      bio: row.bio,
      isPrivate: isPrivate(row),
      hasAvatar: Boolean(row.has_avatar),
      hasCover: Boolean(row.has_cover),
    };
  }

  /** GET /api/users/:username/avatar */
  @Get(':username/avatar')
  avatar(@Param('username') username: string, @CurrentUser() viewer: AuthUser | null) {
    return this.media(username, 'avatar', viewer);
  }

  /** GET /api/users/:username/cover */
  @Get(':username/cover')
  cover(@Param('username') username: string, @CurrentUser() viewer: AuthUser | null) {
    return this.media(username, 'cover', viewer);
  }

  /** The image's bytes with its stored MIME type, under the same rules as the profile. 404 when not set. */
  private async media(username: string, kind: MediaKind, viewer: AuthUser | null) {
    const row = await this.users.findMedia(username, kind);
    assertVisible(row, viewer);
    if (!row.data) throw new NotFoundException('No image');
    return new StreamableFile(row.data, { type: row.type ?? 'application/octet-stream' });
  }
}

interface VisibilityFields {
  username: string;
  user_status: UserStatus;
  is_private: number;
}

/** Private by its setting, or because it's the root account. */
function isPrivate(row: VisibilityFields) {
  return Boolean(row.is_private) || isRootAccount(row.username);
}

/** 404 for an unknown or DELETED user; 401 for a private profile when no one is logged in. */
function assertVisible<T extends VisibilityFields>(
  row: T | undefined,
  viewer: AuthUser | null,
): asserts row is T {
  if (!row || row.user_status === 'DELETED') throw new NotFoundException('Profile not found');
  if (isPrivate(row) && !viewer) throw new UnauthorizedException('This profile is private');
}
