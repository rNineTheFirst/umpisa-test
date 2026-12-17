import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuditRepository, type AuditAction } from '../audit/audit.repository.js';
import { DB_POOL, DbPool } from '../database/database.module.js';
import { isRootAccount, type AuthUser, type Role } from '../auth/auth-user.js';
import { UsersRepository } from '../auth/users.repository.js';
import { RolesRepository } from '../roles/roles.repository.js';
import { displayName } from '../users/display-name.js';
import { canDelete, canWrite, type Reaction } from './content-permissions.js';
import { PostsRepository, type AuthorFields, type ReactionTarget } from './posts.repository.js';

/** Shared by the posts and comments controllers: visibility, the author summary, reactions. */
@Injectable()
export class PostsService {
  constructor(
    readonly posts: PostsRepository,
    readonly roles: RolesRepository,
    private readonly audit: AuditRepository,
    private readonly users: UsersRepository,
    @Inject(DB_POOL) private readonly db: DbPool,
  ) {}

  /** Runs a change and its audit entry in one transaction. */
  transaction<T>(work: () => Promise<T>) {
    return this.db.transaction(work);
  }

  /** The author as responses show them. */
  author(row: AuthorFields) {
    return {
      username: row.author_username,
      displayName: displayName(
        { f_name: row.author_f_name, m_name: row.author_m_name, l_name: row.author_l_name },
        row.author_name_format,
      ),
      role: row.author_role,
      hasAvatar: Boolean(row.author_has_avatar),
    };
  }

  /**
   * 404 for a missing or deleted post or comment, or a DELETED author; 401 when
   * the author's profile is private (or is the root account) and no one is
   * logged in. Posts take their author's visibility; comments their post's.
   */
  assertVisible<T extends AuthorFields & { deleted_at: Date | null }>(
    row: T | undefined,
    viewer: AuthUser | null,
    what = 'Post',
  ): asserts row is T {
    if (!row || row.deleted_at || row.author_status === 'DELETED') {
      throw new NotFoundException(`${what} not found`);
    }
    const isPrivate = Boolean(row.author_is_private) || isRootAccount(row.author_username);
    if (isPrivate && !viewer) throw new UnauthorizedException('This post is private');
  }

  /**
   * A profile's owner, under the profile's rules: 404 for an unknown or DELETED
   * user, 401 for a private profile (or the root account) when no one is logged in.
   */
  async visibleProfile(username: string, viewer: AuthUser | null) {
    const owner = await this.users.findProfileByUsername(username);
    if (!owner || owner.user_status === 'DELETED') throw new NotFoundException('Profile not found');
    if ((owner.is_private || isRootAccount(owner.username)) && !viewer) {
      throw new UnauthorizedException('This profile is private');
    }
    return owner;
  }

  /** The post, visible to the viewer, or 404/401. */
  async visiblePost(id: number, viewer: AuthUser | null) {
    const post = await this.posts.findPost(id);
    this.assertVisible(post, viewer);
    return post;
  }

  /** A comment whose post is visible to the viewer, or 404/401. */
  async visibleComment(id: number, viewer: AuthUser | null) {
    const comment = await this.posts.findComment(id);
    this.assertVisible(comment, viewer, 'Comment');
    await this.visiblePost(comment.post_id, viewer);
    return comment;
  }

  assertCanWrite(viewer: AuthUser | null): asserts viewer is AuthUser {
    if (!viewer) throw new UnauthorizedException();
    if (!canWrite(viewer)) throw new ForbiddenException('Change your temporary password first');
  }

  /** The trimmed text, or 400 when it's blank. */
  required(value: string, name: string) {
    const trimmed = value.trim();
    if (!trimmed) throw new BadRequestException(`${name} is required`);
    return trimmed;
  }

  log(viewer: AuthUser | null, action: AuditAction, targetId: number, details: unknown) {
    return this.audit.log({
      actor: viewer ? { id: viewer.id, role: viewer.role } : null,
      action,
      targetId,
      details,
    });
  }

  /** Sets, changes or (with null) removes the viewer's own reaction, and logs it. */
  async react(
    viewer: AuthUser,
    target: ReactionTarget,
    id: number,
    owner: { postId: number; authorId: number },
    reaction: Reaction | null,
  ) {
    await this.transaction(async () => {
      const before = await this.posts.findReaction(target, id, viewer.id);
      if (before === reaction) return;
      if (reaction) await this.posts.setReaction(target, id, viewer.id, reaction);
      else await this.posts.removeReaction(target, id, viewer.id);
      await this.log(
        viewer,
        `${target}_reaction.${reaction ? 'set' : 'delete'}` as AuditAction,
        owner.authorId,
        { postId: owner.postId, ...(target === 'comment' ? { commentId: id } : {}), before, after: reaction },
      );
    });
  }

  /** Who reacted, with whether the viewer may delete each reaction. */
  async reactors(viewer: AuthUser | null, target: ReactionTarget, id: number) {
    const [rows, levels] = await Promise.all([this.posts.listReactors(target, id), this.roles.levels()]);
    return rows.map((row) => ({
      userId: row.user_id,
      username: row.username,
      displayName: displayName(row, row.name_format),
      reaction: row.reaction,
      canDelete: canDelete(viewer, { id: row.user_id, role: row.role }, levels),
    }));
  }

  /** Deletes someone's reaction (yours, or a Moderator's and up on those at or below them), and logs it. */
  async deleteReactionOf(
    viewer: AuthUser,
    target: ReactionTarget,
    id: number,
    postId: number,
    reactor: { id: number; role: Role } | undefined,
  ) {
    if (!reactor) throw new NotFoundException('Reaction not found');
    const levels = await this.roles.levels();
    if (!canDelete(viewer, reactor, levels)) {
      throw new ForbiddenException("You can't delete this reaction");
    }
    await this.transaction(async () => {
      const before = await this.posts.findReaction(target, id, reactor.id);
      if (!before) throw new NotFoundException('Reaction not found');
      await this.posts.removeReaction(target, id, reactor.id);
      await this.log(viewer, `${target}_reaction.delete` as AuditAction, reactor.id, {
        postId,
        ...(target === 'comment' ? { commentId: id } : {}),
        before,
        after: null,
      });
    });
  }
}
