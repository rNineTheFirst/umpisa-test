import { Controller, ForbiddenException, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-user.js';
import { assertNotTemp, hasRoleAtLeast } from '../auth/permissions.js';
import { RolesRepository } from '../roles/roles.repository.js';
import { AuditRepository } from './audit.repository.js';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto.js';

@Controller('audit-logs')
export class AuditController {
  constructor(
    private readonly audit: AuditRepository,
    private readonly roles: RolesRepository,
  ) {}

  /**
   * GET /api/audit-logs: Moderator and up (not TEMP). Each role sees the entries
   * of its own role and below (the actor's role at the time); failed logins
   * (no actor) only Admin and Root. Newest first, `{ items, total }`.
   */
  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() query: ListAuditLogsDto) {
    assertNotTemp(user);
    const levels = await this.roles.levels();
    if (!hasRoleAtLeast(levels, user.role, 'MODERATOR')) {
      throw new ForbiddenException('Only Moderators and above can see the audit logs');
    }
    return this.audit.list({
      viewerLevel: levels[user.role],
      seesAnonymous: hasRoleAtLeast(levels, user.role, 'ADMIN'),
      action: query.action,
      actor: query.actor?.trim() || undefined,
      page: Math.max(1, Number(query.page ?? 1)),
      pageSize: Number(query.pageSize ?? 20),
    });
  }
}
