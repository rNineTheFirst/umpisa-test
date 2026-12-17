import type { AuthUser, Role } from '../auth/auth-user.js';
import type { RoleLevels } from '../roles/roles.repository.js';

export const REACTIONS = ['LAUGH', 'LIKE', 'HEART', 'SAD', 'WOW', 'CLAP'] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Creating posts, comments and reactions: logged in, not TEMP. */
export const canWrite = (viewer: AuthUser | null): viewer is AuthUser =>
  !!viewer && viewer.user_status !== 'TEMP';

/** Users edit only their own posts and comments. */
export const canEdit = (viewer: AuthUser | null, authorId: number) =>
  canWrite(viewer) && viewer.id === authorId;

/**
 * Deleting a post, comment or reaction: your own, or, from Moderator up, one
 * whose author's role is at or below yours (Moderators: not Admins' or Root's;
 * Admins: not Root's; Root: all). By the roles table's levels.
 */
export const canDelete = (
  viewer: AuthUser | null,
  author: { id: number; role: Role },
  levels: RoleLevels,
) =>
  canWrite(viewer) &&
  (viewer.id === author.id ||
    (levels[viewer.role] >= levels.MODERATOR && levels[author.role] <= levels[viewer.role]));
