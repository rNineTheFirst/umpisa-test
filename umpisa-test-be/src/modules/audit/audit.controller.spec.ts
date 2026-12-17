import { ForbiddenException } from '@nestjs/common';
import type { RolesRepository } from '../roles/roles.repository.js';
import { as, makeAudit, makeRoles, makeUser } from '../../../test/unit-helpers.js';
import { AuditController } from './audit.controller.js';
import type { AuditRepository } from './audit.repository.js';

function setup() {
  const audit = makeAudit();
  audit.list.mockResolvedValue({ items: [], total: 0 });
  const controller = new AuditController(as<AuditRepository>(audit), as<RolesRepository>(makeRoles()));
  return { controller, audit };
}

describe('AuditController.list', () => {
  it('refuses users and TEMP accounts', async () => {
    const { controller } = setup();
    await expect(controller.list(makeUser({ role: 'USER' }), {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.list(makeUser({ role: 'ROOT', user_status: 'TEMP' }), {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('shows a moderator their level and below, without failed logins, 20 a page by default', async () => {
    const { controller, audit } = setup();
    await controller.list(makeUser({ role: 'MODERATOR' }), {});
    expect(audit.list).toHaveBeenCalledWith({
      viewerLevel: 5,
      seesAnonymous: false,
      action: undefined,
      actor: undefined,
      page: 1,
      pageSize: 20,
    });
  });

  it('lets admins see entries with no actor, and passes the filters and paging', async () => {
    const { controller, audit } = setup();
    await controller.list(makeUser({ role: 'ADMIN' }), {
      action: 'auth.login',
      actor: '  ann ',
      page: '2',
      pageSize: '50',
    });
    expect(audit.list).toHaveBeenCalledWith({
      viewerLevel: 10,
      seesAnonymous: true,
      action: 'auth.login',
      actor: 'ann',
      page: 2,
      pageSize: 50,
    });
  });
});
