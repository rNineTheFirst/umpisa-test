import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Put,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-user.js';
import { UsersRepository } from '../auth/users.repository.js';
import { canDelete, canEdit } from './content-permissions.js';
import { CommentDto, ReactionDto } from './dto/posts.dto.js';
import { PostsService } from './posts.service.js';

/** One comment: edit, delete, reactions. Same rules as posts. */
@Controller('comments')
@Authenticate({ optional: true })
export class CommentsController {
  constructor(
    private readonly service: PostsService,
    private readonly users: UsersRepository,
  ) {}

  /** PATCH /api/comments/:id: your own comment only. */
  @Patch(':id')
  @HttpCode(204)
  async update(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: CommentDto,
  ) {
    this.service.assertCanWrite(viewer);
    const comment = await this.service.visibleComment(id, viewer);
    if (!canEdit(viewer, comment.author_id)) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    const text = this.service.required(body.body, 'Comment');
    if (text === comment.body) return;
    await this.service.transaction(async () => {
      await this.service.posts.updateComment(id, text);
      await this.service.log(viewer, 'comment.update', comment.author_id, {
        postId: comment.post_id,
        commentId: id,
        before: { body: comment.body },
        after: { body: text },
      });
    });
  }

  /** DELETE /api/comments/:id: soft delete; yours, or by role. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() viewer: AuthUser | null, @Param('id', ParseIntPipe) id: number) {
    this.service.assertCanWrite(viewer);
    const comment = await this.service.visibleComment(id, viewer);
    const levels = await this.service.roles.levels();
    if (!canDelete(viewer, { id: comment.author_id, role: comment.author_role }, levels)) {
      throw new ForbiddenException("You can't delete this comment");
    }
    await this.service.transaction(async () => {
      await this.service.posts.softDeleteComment(id);
      await this.service.log(viewer, 'comment.delete', comment.author_id, {
        postId: comment.post_id,
        commentId: id,
        before: { body: comment.body },
      });
    });
  }

  /** PUT /api/comments/:id/reaction */
  @Put(':id/reaction')
  @HttpCode(204)
  async react(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ReactionDto,
  ) {
    this.service.assertCanWrite(viewer);
    const comment = await this.service.visibleComment(id, viewer);
    await this.service.react(
      viewer,
      'comment',
      id,
      { postId: comment.post_id, authorId: comment.author_id },
      body.reaction,
    );
  }

  /** DELETE /api/comments/:id/reaction */
  @Delete(':id/reaction')
  @HttpCode(204)
  async unreact(@CurrentUser() viewer: AuthUser | null, @Param('id', ParseIntPipe) id: number) {
    this.service.assertCanWrite(viewer);
    const comment = await this.service.visibleComment(id, viewer);
    await this.service.react(viewer, 'comment', id, { postId: comment.post_id, authorId: comment.author_id }, null);
  }

  /** GET /api/comments/:id/reactions */
  @Get(':id/reactions')
  async reactions(@CurrentUser() viewer: AuthUser | null, @Param('id', ParseIntPipe) id: number) {
    await this.service.visibleComment(id, viewer);
    return this.service.reactors(viewer, 'comment', id);
  }

  /** DELETE /api/comments/:id/reactions/:userId */
  @Delete(':id/reactions/:userId')
  @HttpCode(204)
  async deleteReaction(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    this.service.assertCanWrite(viewer);
    const comment = await this.service.visibleComment(id, viewer);
    await this.service.deleteReactionOf(viewer, 'comment', id, comment.post_id, await this.users.findRole(userId));
  }
}
