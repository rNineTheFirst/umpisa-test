import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuditRepository } from '../audit/audit.repository.js';
import type { UsersRepository } from '../auth/users.repository.js';
import type { DbPool } from '../database/database.module.js';
import type { RolesRepository } from '../roles/roles.repository.js';
import { as, makeAudit, makeDb, makeRoles, makeUser } from '../../../test/unit-helpers.js';
import { UsersController } from './users.controller.js';

function setup() {
  const users = {
    findProfileByUsername: vi.fn(),
    findMedia: vi.fn(),
    list: vi.fn(async () => ({ rows: [], total: 0 })),
    findRole: vi.fn(),
    updateRole: vi.fn(),
  };
  const audit = makeAudit();
  const db = makeDb();
  const controller = new UsersController(
    as<UsersRepository>(users),
    as<RolesRepository>(makeRoles()),
    as<AuditRepository>(audit),
    as<DbPool>(db),
  );
  return { controller, users, audit, db };
}

const profileRow = (overrides = {}) => ({
  id: 7,
  username: 'jane',
  role: 'USER',
  user_status: 'NORMAL',
  f_name: 'Jane',
  m_name: 'Q',
  l_name: 'Doe',
  name_format: 'FULL',
  bio: null,
  is_private: 0,
  has_avatar: 1,
  has_cover: 0,
  ...overrides,
});

describe('UsersController.profile', () => {
  it('returns a public profile to anyone, with the name in its format', async () => {
    const { controller, users } = setup();
    users.findProfileByUsername.mockResolvedValue(profileRow());
    await expect(controller.profile('jane', null)).resolves.toMatchObject({
      username: 'jane',
      displayName: 'Jane Q Doe',
      isPrivate: false,
      hasAvatar: true,
      hasCover: false,
    });
  });

  it('is 404 for an unknown or DELETED user', async () => {
    const { controller, users } = setup();
    users.findProfileByUsername.mockResolvedValue(undefined);
    await expect(controller.profile('nobody', null)).rejects.toBeInstanceOf(NotFoundException);
    users.findProfileByUsername.mockResolvedValue(profileRow({ user_status: 'DELETED' }));
    await expect(controller.profile('jane', makeUser())).rejects.toBeInstanceOf(NotFoundException);
  });

  it('is 401 for a private profile when logged out, and shown when logged in', async () => {
    const { controller, users } = setup();
    users.findProfileByUsername.mockResolvedValue(profileRow({ is_private: 1 }));
    await expect(controller.profile('jane', null)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.profile('jane', makeUser())).resolves.toMatchObject({ isPrivate: true });
  });

  it('treats the root account as private whatever is_private says', async () => {
    const { controller, users } = setup();
    users.findProfileByUsername.mockResolvedValue(profileRow({ username: 'root', role: 'ROOT', is_private: 0 }));
    await expect(controller.profile('root', null)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.profile('root', makeUser())).resolves.toMatchObject({ isPrivate: true });
  });
});

describe('UsersController.list', () => {
  it('is only for Admin and Root, and not for TEMP accounts', async () => {
    const { controller } = setup();
    await expect(controller.list(makeUser({ role: 'MODERATOR' }), {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.list(makeUser({ role: 'ADMIN', user_status: 'TEMP' }), {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('passes the trimmed search and paging, defaulting to 20 a page', async () => {
    const { controller, users } = setup();
    await controller.list(makeUser({ role: 'ADMIN' }), { search: '  jo ', page: '3' });
    expect(users.list).toHaveBeenCalledWith('jo', 3, 20);
  });
});

describe('UsersController.updateRole', () => {
  const admin = makeUser({ id: 1, role: 'ADMIN' });
  const root = makeUser({ id: 2, username: 'root', role: 'ROOT' });

  it('changes a lower role and logs it, in one transaction', async () => {
    const { controller, users, audit, db } = setup();
    users.findRole.mockResolvedValue({ id: 9, username: 'bob', role: 'USER' });
    await controller.updateRole(admin, 9, { role: 'MODERATOR' });
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(users.updateRole).toHaveBeenCalledWith(9, 'MODERATOR');
    expect(audit.log).toHaveBeenCalledWith({
      actor: { id: 1, role: 'ADMIN' },
      action: 'users.role.update',
      targetId: 9,
      details: { before: { role: 'USER' }, after: { role: 'MODERATOR' } },
    });
  });

  it("refuses your own role, Root's role, and users not below you", async () => {
    const { controller, users } = setup();
    users.findRole.mockResolvedValue({ id: 1, username: 'user1', role: 'ADMIN' });
    await expect(controller.updateRole(admin, 1, { role: 'USER' })).rejects.toThrow("can't change your own role");
    users.findRole.mockResolvedValue({ id: 2, username: 'root', role: 'ROOT' });
    await expect(controller.updateRole(admin, 2, { role: 'USER' })).rejects.toThrow("Root's role");
    users.findRole.mockResolvedValue({ id: 5, username: 'peer', role: 'ADMIN' });
    await expect(controller.updateRole(admin, 5, { role: 'USER' })).rejects.toThrow('below you');
  });

  it('only Root can make someone an Admin', async () => {
    const { controller, users } = setup();
    users.findRole.mockResolvedValue({ id: 9, username: 'bob', role: 'USER' });
    await expect(controller.updateRole(admin, 9, { role: 'ADMIN' })).rejects.toThrow('roles below your own');
    await expect(controller.updateRole(root, 9, { role: 'ADMIN' })).resolves.toBeUndefined();
  });

  it('is 400 for the role they already have, 404 for an unknown user, 403 for moderators', async () => {
    const { controller, users } = setup();
    users.findRole.mockResolvedValue({ id: 9, username: 'bob', role: 'USER' });
    await expect(controller.updateRole(admin, 9, { role: 'USER' })).rejects.toBeInstanceOf(BadRequestException);
    users.findRole.mockResolvedValue(undefined);
    await expect(controller.updateRole(admin, 9, { role: 'USER' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.updateRole(makeUser({ role: 'MODERATOR' }), 9, { role: 'USER' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(users.updateRole).not.toHaveBeenCalled();
  });
});
