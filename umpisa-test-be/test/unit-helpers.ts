// Helpers for unit tests: users, role levels, and mocks of the repositories and
// services the controllers depend on. In test/, which the build leaves out.
import type { AuthUser, Role, UserStatus } from '../src/modules/auth/auth-user.js';
import type { RoleLevels } from '../src/modules/roles/roles.repository.js';

export const LEVELS: RoleLevels = { USER: 0, MODERATOR: 5, ADMIN: 10, ROOT: 15 };

/** A logged-in user as `@CurrentUser()` gives it. */
export function makeUser(overrides: Partial<AuthUser> & { id?: number; role?: Role; user_status?: UserStatus } = {}): AuthUser {
  const id = overrides.id ?? 1;
  return {
    id,
    username: `user${id}`,
    role: 'USER',
    user_status: 'NORMAL',
    f_name: 'First',
    m_name: null,
    l_name: 'Last',
    name_format: 'DEFAULT',
    bio: null,
    is_private: false,
    has_avatar: false,
    has_cover: false,
    ...overrides,
  };
}

/** A DbPool whose transaction just runs the work, recording that it did. */
export function makeDb() {
  return {
    transaction: vi.fn(async <T>(work: () => Promise<T>) => work()),
    execute: vi.fn(),
    query: vi.fn(),
  };
}

/** The audit repository: records entries. */
export function makeAudit() {
  return { log: vi.fn(async () => undefined), list: vi.fn() };
}

/** The roles repository with the starting levels. */
export function makeRoles(levels: RoleLevels = LEVELS) {
  return { levels: vi.fn(async () => levels) };
}

/** Casts a partial mock to the type a constructor expects. */
export const as = <T>(mock: unknown) => mock as T;
