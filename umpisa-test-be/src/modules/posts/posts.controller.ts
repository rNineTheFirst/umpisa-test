import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-user.js';
import { UsersRepository } from '../auth/users.repository.js';
import { canDelete, canEdit } from './content-permissions.js';
import {
  CommentDto,
  CreatePostDto,
  FeedQueryDto,
  OffsetQueryDto,
  ReactionDto,
  ShareTokenParam,
  UpdatePostDto,
} from './dto/posts.dto.js';
import type { FeedRow, TrendWeights } from './posts.repository.js';
import { PostsService } from './posts.service.js';

const FEED_PAGE = 20;
const COMMENTS_PAGE = 20;

/**
 * Posts, their comments list, reactions and shares. Reading is open to
 * logged-out visitors (posts by private authors need a login); writing needs a
 * logged-in, non-TEMP user, except sharing, which anyone can do.
 */
@Controller()
@Authenticate({ optional: true })
export class PostsController {
  private readonly weights: TrendWeights;

  constructor(
    private readonly service: PostsService,
    private readonly users: UsersRepository,
    config: ConfigService,
  ) {
    const number = (key: string) => {
      const value = Number(config.getOrThrow<string>(key));
      if (!Number.isFinite(value)) throw new Error(`${key} must be a number`);
      return value;
    };
    this.weights = {
      likes: number('API_TREND_W_LIKES'),
      comments: number('API_TREND_W_COMMENTS'),
      shares: number('API_TREND_W_SHARES'),
      gravity: number('API_TREND_GRAVITY'),
    };
  }

  /**
   * GET /api/posts?sort=trending|newest&offset=&asOf=: 20 posts per page (trending
   * when sort is left out). Private authors' posts only for logged-in viewers. `{ items, asOf }`.
   */
  @Get('posts')
  async feed(@CurrentUser() viewer: AuthUser | null, @Query() query: FeedQueryDto) {
    const asOf = query.asOf ? new Date(query.asOf) : new Date();
    const rows = await this.service.posts.feed(
      query.sort ?? 'trending',
      viewer !== null,
      asOf,
      Number(query.offset ?? 0),
      FEED_PAGE,
      this.weights,
    );
    return { asOf: asOf.toISOString(), items: await this.feedItems(rows, viewer) };
  }

  /** GET /api/users/:username/posts?offset=&asOf=: a profile's Posts tab, newest first, as feed items. */
  @Get('users/:username/posts')
  async userPosts(
    @CurrentUser() viewer: AuthUser | null,
    @Param('username') username: string,
    @Query() query: FeedQueryDto,
  ) {
    const owner = await this.service.visibleProfile(username, viewer);
    const asOf = query.asOf ? new Date(query.asOf) : new Date();
    // The profile is visible to this viewer, so all of the owner's posts are too.
    const rows = await this.service.posts.feed(
      'newest',
      true,
      asOf,
      Number(query.offset ?? 0),
      FEED_PAGE,
      this.weights,
      owner.id,
    );
    return { asOf: asOf.toISOString(), items: await this.feedItems(rows, viewer) };
  }

  /** GET /api/users/:username/comments?offset=: a profile's Comments tab, newest first, with each comment's post. */
  @Get('users/:username/comments')
  async userComments(
    @CurrentUser() viewer: AuthUser | null,
    @Param('username') username: string,
    @Query() query: OffsetQueryDto,
  ) {
    const owner = await this.service.visibleProfile(username, viewer);
    const rows = await this.service.posts.userComments(owner.id, viewer !== null, Number(query.offset ?? 0), FEED_PAGE);
    return {
      items: rows.map((row) => ({
        id: row.id,
        body: row.body,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        post: { id: row.post_id, title: row.post_title },
      })),
    };
  }

  /** GET /api/users/:username/reactions?offset=: a profile's Reactions tab (posts and comments), newest first. */
  @Get('users/:username/reactions')
  async userReactions(
    @CurrentUser() viewer: AuthUser | null,
    @Param('username') username: string,
    @Query() query: OffsetQueryDto,
  ) {
    const owner = await this.service.visibleProfile(username, viewer);
    const rows = await this.service.posts.userReactions(owner.id, viewer !== null, Number(query.offset ?? 0), FEED_PAGE);
    return {
      items: rows.map((row) => ({
        kind: row.kind,
        reaction: row.reaction,
        createdAt: row.created_at,
        post: { id: row.post_id, title: row.post_title },
        commentId: row.comment_id,
      })),
    };
  }

  /** Feed rows as the API sends them, with what the viewer may do. */
  private async feedItems(rows: FeedRow[], viewer: AuthUser | null) {
    const ids = rows.map((row) => row.id);
    const [levels, reactions, mine] = await Promise.all([
      this.service.roles.levels(),
      this.service.posts.reactionCounts('post', ids),
      viewer ? this.service.posts.myReactions('post', ids, viewer.id) : new Map(),
    ]);
    return rows.map((row) => ({
        id: row.id,
        title: row.title,
        excerpt: row.excerpt,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: this.service.author(row),
        counts: {
          reactions: Number(row.reactions),
          comments: Number(row.comments),
          shares: Number(row.copies) + Number(row.visits),
        },
        reactions: reactions.get(row.id) ?? {},
        myReaction: mine.get(row.id) ?? null,
        canEdit: canEdit(viewer, row.author_id),
        canDelete: canDelete(viewer, { id: row.author_id, role: row.author_role }, levels),
    }));
  }

  /** GET /api/posts/:id: the post, reaction counts by kind, your reaction, and what you may do. */
  @Get('posts/:id')
  async post(@CurrentUser() viewer: AuthUser | null, @Param('id', ParseIntPipe) id: number) {
    const post = await this.service.visiblePost(id, viewer);
    const [counts, reactions, mine, levels] = await Promise.all([
      this.service.posts.postCounts(id),
      this.service.posts.reactionCounts('post', [id]),
      viewer ? this.service.posts.myReactions('post', [id], viewer.id) : new Map(),
      this.service.roles.levels(),
    ]);
    return {
      id: post.id,
      title: post.title,
      body: post.body,
      createdAt: post.created_at,
      updatedAt: post.updated_at,
      author: this.service.author(post),
      reactions: reactions.get(id) ?? {},
      myReaction: mine.get(id) ?? null,
      counts,
      canEdit: canEdit(viewer, post.author_id),
      canDelete: canDelete(viewer, { id: post.author_id, role: post.author_role }, levels),
    };
  }

  /** POST /api/posts: `{ id }`. */
  @Post('posts')
  async create(@CurrentUser() viewer: AuthUser | null, @Body() body: CreatePostDto) {
    this.service.assertCanWrite(viewer);
    const title = this.service.required(body.title, 'Title');
    const text = this.service.required(body.body, 'Body');
    const id = await this.service.transaction(async () => {
      const postId = await this.service.posts.createPost(viewer.id, title, text);
      await this.service.log(viewer, 'post.create', viewer.id, { postId, after: { title } });
      return postId;
    });
    return { id };
  }

  /** PATCH /api/posts/:id: your own post only. */
  @Patch('posts/:id')
  @HttpCode(204)
  async update(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdatePostDto,
  ) {
    this.service.assertCanWrite(viewer);
    const post = await this.service.visiblePost(id, viewer);
    if (!canEdit(viewer, post.author_id)) throw new ForbiddenException('You can only edit your own posts');
    const fields = {
      title: body.title === undefined ? undefined : this.service.required(body.title, 'Title'),
      body: body.body === undefined ? undefined : this.service.required(body.body, 'Body'),
    };
    if (fields.title === undefined && fields.body === undefined) {
      throw new BadRequestException('Nothing to update');
    }
    const before: Record<string, string> = {};
    const after: Record<string, string> = {};
    for (const key of ['title', 'body'] as const) {
      if (fields[key] !== undefined && fields[key] !== post[key]) {
        before[key] = post[key];
        after[key] = fields[key];
      }
    }
    if (Object.keys(after).length === 0) return;
    await this.service.transaction(async () => {
      await this.service.posts.updatePost(id, fields);
      await this.service.log(viewer, 'post.update', post.author_id, { postId: id, before, after });
    });
  }

  /** DELETE /api/posts/:id: soft delete; yours, or by role (see canDelete). */
  @Delete('posts/:id')
  @HttpCode(204)
  async remove(@CurrentUser() viewer: AuthUser | null, @Param('id', ParseIntPipe) id: number) {
    this.service.assertCanWrite(viewer);
    const post = await this.service.visiblePost(id, viewer);
    const levels = await this.service.roles.levels();
    if (!canDelete(viewer, { id: post.author_id, role: post.author_role }, levels)) {
      throw new ForbiddenException("You can't delete this post");
    }
    await this.service.transaction(async () => {
      await this.service.posts.softDeletePost(id);
      await this.service.log(viewer, 'post.delete', post.author_id, { postId: id, before: { title: post.title } });
    });
  }

  /** GET /api/posts/:id/comments?offset=: 20 per page, oldest first. `{ items, total }`. */
  @Get('posts/:id/comments')
  async comments(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: OffsetQueryDto,
  ) {
    await this.service.visiblePost(id, viewer);
    const { rows, total } = await this.service.posts.listComments(id, Number(query.offset ?? 0), COMMENTS_PAGE);
    const ids = rows.map((row) => row.id);
    const [reactions, mine, levels] = await Promise.all([
      this.service.posts.reactionCounts('comment', ids),
      viewer ? this.service.posts.myReactions('comment', ids, viewer.id) : new Map(),
      this.service.roles.levels(),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        body: row.body,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: this.service.author(row),
        reactions: reactions.get(row.id) ?? {},
        myReaction: mine.get(row.id) ?? null,
        canEdit: canEdit(viewer, row.author_id),
        canDelete: canDelete(viewer, { id: row.author_id, role: row.author_role }, levels),
      })),
    };
  }

  /** POST /api/posts/:id/comments: `{ id }`. */
  @Post('posts/:id/comments')
  async comment(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: CommentDto,
  ) {
    this.service.assertCanWrite(viewer);
    const post = await this.service.visiblePost(id, viewer);
    const text = this.service.required(body.body, 'Comment');
    const commentId = await this.service.transaction(async () => {
      const newId = await this.service.posts.createComment(id, viewer.id, text);
      await this.service.log(viewer, 'comment.create', post.author_id, {
        postId: id,
        commentId: newId,
        after: { body: text },
      });
      return newId;
    });
    return { id: commentId };
  }

  /** PUT /api/posts/:id/reaction: set or change your reaction. */
  @Put('posts/:id/reaction')
  @HttpCode(204)
  async react(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ReactionDto,
  ) {
    this.service.assertCanWrite(viewer);
    const post = await this.service.visiblePost(id, viewer);
    await this.service.react(viewer, 'post', id, { postId: id, authorId: post.author_id }, body.reaction);
  }

  /** DELETE /api/posts/:id/reaction: remove your reaction. */
  @Delete('posts/:id/reaction')
  @HttpCode(204)
  async unreact(@CurrentUser() viewer: AuthUser | null, @Param('id', ParseIntPipe) id: number) {
    this.service.assertCanWrite(viewer);
    const post = await this.service.visiblePost(id, viewer);
    await this.service.react(viewer, 'post', id, { postId: id, authorId: post.author_id }, null);
  }

  /** GET /api/posts/:id/reactions: who reacted, and whether you may delete each. */
  @Get('posts/:id/reactions')
  async reactions(@CurrentUser() viewer: AuthUser | null, @Param('id', ParseIntPipe) id: number) {
    await this.service.visiblePost(id, viewer);
    return this.service.reactors(viewer, 'post', id);
  }

  /** DELETE /api/posts/:id/reactions/:userId: delete someone's reaction (by role). */
  @Delete('posts/:id/reactions/:userId')
  @HttpCode(204)
  async deleteReaction(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    this.service.assertCanWrite(viewer);
    await this.service.visiblePost(id, viewer);
    await this.service.deleteReactionOf(viewer, 'post', id, id, await this.users.findRole(userId));
  }

  /** POST /api/posts/:id/shares: anyone (logged out too), at most 20 a minute per IP. `{ token }` for the copied link's ?share=. */
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('posts/:id/shares')
  async share(@CurrentUser() viewer: AuthUser | null, @Param('id', ParseIntPipe) id: number) {
    const post = await this.service.visiblePost(id, viewer);
    const token = randomBytes(16).toString('base64url'); // 22 characters
    await this.service.transaction(async () => {
      await this.service.posts.createShare(token, id, viewer?.id ?? null);
      await this.service.log(viewer, 'share.create', post.author_id, { postId: id, token });
    });
    return { token };
  }

  /**
   * POST /api/shares/:token/visits: counts a visit of a shared link (the frontend
   * sends it once per browser), at most 30 a minute per IP.
   */
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('shares/:token/visits')
  @HttpCode(204)
  async visit(@CurrentUser() viewer: AuthUser | null, @Param() { token }: ShareTokenParam) {
    const share = await this.service.posts.findShare(token);
    if (!share) throw new NotFoundException('Share not found');
    await this.service.visiblePost(share.post_id, viewer);
    await this.service.posts.addShareVisit(token);
  }
}
