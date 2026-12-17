import type { AuthUser, Role } from '../auth/auth-user.js';
import type { RoleLevels } from '../roles/roles.repository.js';
import { canDelete, canEdit, canWrite } from './content-permissions.js';

const levels: RoleLevels = { USER: 0, MODERATOR: 5, ADMIN: 10, ROOT: 15 };

const user = (id: number, role: Role, user_status: AuthUser['user_status'] = 'NORMAL'): AuthUser => ({
  id,
  username: `u${id}`,
  role,
  user_status,
  f_name: 'F',
  m_name: null,
  l_name: 'L',
  name_format: 'DEFAULT',
  bio: null,
  is_private: false,
  has_avatar: false,
  has_cover: false,
});

describe('content permissions', () => {
  it('only logged-in, non-TEMP users can write', () => {
    expect(canWrite(null)).toBe(false);
    expect(canWrite(user(1, 'ADMIN', 'TEMP'))).toBe(false);
    expect(canWrite(user(1, 'USER'))).toBe(true);
  });

  it('users edit only their own content', () => {
    expect(canEdit(user(1, 'USER'), 1)).toBe(true);
    expect(canEdit(user(1, 'ROOT'), 2)).toBe(false);
  });

  it('anyone deletes their own content', () => {
    expect(canDelete(user(1, 'USER'), { id: 1, role: 'USER' }, levels)).toBe(true);
  });

  it("users can't delete others' content", () => {
    expect(canDelete(user(1, 'USER'), { id: 2, role: 'USER' }, levels)).toBe(false);
  });

  it("moderators delete users' and moderators' content, not admins' or root's", () => {
    const mod = user(1, 'MODERATOR');
    expect(canDelete(mod, { id: 2, role: 'USER' }, levels)).toBe(true);
    expect(canDelete(mod, { id: 2, role: 'MODERATOR' }, levels)).toBe(true);
    expect(canDelete(mod, { id: 2, role: 'ADMIN' }, levels)).toBe(false);
    expect(canDelete(mod, { id: 2, role: 'ROOT' }, levels)).toBe(false);
  });

  it("admins delete admins' content, not root's; root deletes all", () => {
    expect(canDelete(user(1, 'ADMIN'), { id: 2, role: 'ADMIN' }, levels)).toBe(true);
    expect(canDelete(user(1, 'ADMIN'), { id: 2, role: 'ROOT' }, levels)).toBe(false);
    expect(canDelete(user(1, 'ROOT'), { id: 2, role: 'ADMIN' }, levels)).toBe(true);
  });

  it('follows changed levels', () => {
    const swapped: RoleLevels = { ...levels, MODERATOR: 12 };
    expect(canDelete(user(1, 'MODERATOR'), { id: 2, role: 'ADMIN' }, swapped)).toBe(true);
  });

  it("TEMP accounts can't delete, not even their own", () => {
    expect(canDelete(user(1, 'ROOT', 'TEMP'), { id: 1, role: 'ROOT' }, levels)).toBe(false);
  });
});
