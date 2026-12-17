import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  StreamableFile,
  UnauthorizedException,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { AuditRepository } from '../audit/audit.repository.js';
import { DB_POOL, DbPool } from '../database/database.module.js';
import { isRootAccount, type AuthUser, type UserStatus } from '../auth/auth-user.js';
import { assertNotTemp, hasRoleAtLeast } from '../auth/permissions.js';
import { UsersRepository, type MediaKind } from '../auth/users.repository.js';
import { RolesRepository } from '../roles/roles.repository.js';
import { displayName } from './display-name.js';
import { ListUsersDto } from './dto/list-users.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';

/**
 * Profiles. Open to logged-out visitors: anyone can see a public profile; a
 * private one needs a logged-in user (401 otherwise). The root account is
 * always private. Unknown and DELETED users are 404.
 */
@Controller('users')
@Authenticate({ optional: true })
export class UsersController {
  constructor(
    private readonly users: UsersRepository,
    private readonly roles: RolesRepository,
    private readonly audit: AuditRepository,
    @Inject(DB_POOL) private readonly db: DbPool,
  ) {}

  /**
   * GET /api/users: the dashboard's Users list, for Admin and Root (not TEMP).
   * Everyone, DELETED included, by username. `{ items, total }`.
   */
  @Get()
  @Authenticate({ optional: false })
  async list(@CurrentUser() viewer: AuthUser, @Query() query: ListUsersDto) {
    assertNotTemp(viewer);
    const levels = await this.roles.levels();
    if (!hasRoleAtLeast(levels, viewer.role, 'ADMIN')) {
      throw new ForbiddenException('Only Admins and Root can manage users');
    }
    const page = Math.max(1, Number(query.page ?? 1));
    const pageSize = Number(query.pageSize ?? 20);
    const { rows, total } = await this.users.list(query.search?.trim() || undefined, page, pageSize);
    return {
      items: rows.map((row) => ({
        id: row.id,
        username: row.username,
        displayName: displayName(row, row.name_format),
        role: row.role,
        userStatus: row.user_status,
      })),
      total,
    };
  }

  /**
   * PATCH /api/users/:id/role, by the roles table's levels: a role changes only
   * roles below it, to a role below it (so only Root makes or changes an
   * Admin). Nobody changes their own role, Root's role never changes, and no
   * one can be made ROOT (the DTO refuses it).
   */
  @Patch(':id/role')
  @HttpCode(204)
  @Authenticate({ optional: false })
  async updateRole(
    @CurrentUser() viewer: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateRoleDto,
  ) {
    assertNotTemp(viewer);
    const levels = await this.roles.levels();
    if (!hasRoleAtLeast(levels, viewer.role, 'ADMIN')) {
      throw new ForbiddenException('Only Admins and Root can manage users');
    }
    const target = await this.users.findRole(id);
    if (!target) throw new NotFoundException('User not found');
    if (target.id === viewer.id) throw new ForbiddenException("You can't change your own role");
    if (target.role === 'ROOT' || isRootAccount(target.username)) {
      throw new ForbiddenException("Root's role can't be changed");
    }
    if (levels[target.role] >= levels[viewer.role]) {
      throw new ForbiddenException('You can only change the roles of users below you');
    }
    if (levels[body.role] >= levels[viewer.role]) {
      throw new ForbiddenException('You can only give roles below your own');
    }
    if (body.role === target.role) throw new BadRequestException('The user already has this role');

    await this.db.transaction(async () => {
      await this.users.updateRole(target.id, body.role);
      await this.audit.log({
        actor: { id: viewer.id, role: viewer.role },
        action: 'users.role.update',
        targetId: target.id,
        details: { before: { role: target.role }, after: { role: body.role } },
      });
    });
  }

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
