// Post and comment fixtures and a PostsService built on mocks, for the posts specs.
import type { AuditRepository } from '../src/modules/audit/audit.repository.js';
import type { UsersRepository } from '../src/modules/auth/users.repository.js';
import type { DbPool } from '../src/modules/database/database.module.js';
import type { PostsRepository } from '../src/modules/posts/posts.repository.js';
import { PostsService } from '../src/modules/posts/posts.service.js';
import type { RolesRepository } from '../src/modules/roles/roles.repository.js';
import { as, makeAudit, makeDb, makeRoles } from './unit-helpers.js';

/** A post (or comment) row with its author, as the repository returns it. */
export const contentRow = (overrides: Record<string, unknown> = {}) => ({
  id: 10,
  post_id: 10,
  title: 'Title',
  body: 'Body',
  created_at: new Date(),
  updated_at: null,
  deleted_at: null,
  author_id: 2,
  author_username: 'ann',
  author_f_name: 'Ann',
  author_m_name: null,
  author_l_name: 'Lee',
  author_name_format: 'DEFAULT',
  author_role: 'USER',
  author_status: 'NORMAL',
  author_is_private: 0,
  author_has_avatar: 0,
  ...overrides,
});

export function makePostsRepository() {
  return {
    findPost: vi.fn(async () => contentRow()),
    findComment: vi.fn(async () => contentRow({ id: 20 })),
    findReaction: vi.fn(async (): Promise<string | null> => null),
    setReaction: vi.fn(),
    removeReaction: vi.fn(),
    listReactors: vi.fn(async () => []),
    feed: vi.fn(async () => []),
    reactionCounts: vi.fn(async () => new Map()),
    myReactions: vi.fn(async () => new Map()),
    postCounts: vi.fn(async () => ({ comments: 0, shares: 0 })),
    createPost: vi.fn(async () => 99),
    updatePost: vi.fn(),
    softDeletePost: vi.fn(),
    createShare: vi.fn(),
    findShare: vi.fn(),
    addShareVisit: vi.fn(),
  };
}

export function makeService() {
  const posts = makePostsRepository();
  const users = { findProfileByUsername: vi.fn() };
  const audit = makeAudit();
  const db = makeDb();
  const service = new PostsService(
    as<PostsRepository>(posts),
    as<RolesRepository>(makeRoles()),
    as<AuditRepository>(audit),
    as<UsersRepository>(users),
    as<DbPool>(db),
  );
  return { service, posts, users, audit, db };
}
