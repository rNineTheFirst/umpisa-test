import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { makeUser } from '../../../test/unit-helpers.js';
import { contentRow, makeService } from '../../../test/posts-helpers.js';

describe('PostsService visibility', () => {
  it('is 404 for missing or deleted content and for DELETED authors', async () => {
    const { service, posts } = makeService();
    posts.findPost.mockResolvedValueOnce(undefined as never);
    await expect(service.visiblePost(1, null)).rejects.toBeInstanceOf(NotFoundException);
    posts.findPost.mockResolvedValueOnce(contentRow({ deleted_at: new Date() }));
    await expect(service.visiblePost(1, makeUser())).rejects.toBeInstanceOf(NotFoundException);
    posts.findPost.mockResolvedValueOnce(contentRow({ author_status: 'DELETED' }));
    await expect(service.visiblePost(1, makeUser())).rejects.toBeInstanceOf(NotFoundException);
  });

  it("is 401 for a private author's post (or root's) when logged out", async () => {
    const { service, posts } = makeService();
    posts.findPost.mockResolvedValueOnce(contentRow({ author_is_private: 1 }));
    await expect(service.visiblePost(1, null)).rejects.toBeInstanceOf(UnauthorizedException);
    posts.findPost.mockResolvedValueOnce(contentRow({ author_username: 'root' }));
    await expect(service.visiblePost(1, null)).rejects.toBeInstanceOf(UnauthorizedException);
    posts.findPost.mockResolvedValueOnce(contentRow({ author_is_private: 1 }));
    await expect(service.visiblePost(1, makeUser())).resolves.toBeDefined();
  });

  it("checks a comment's post too", async () => {
    const { service, posts } = makeService();
    posts.findPost.mockResolvedValueOnce(contentRow({ deleted_at: new Date() }));
    await expect(service.visibleComment(20, makeUser())).rejects.toThrow('Post not found');
  });

  it('applies the profile rules to visibleProfile', async () => {
    const { service, users } = makeService();
    users.findProfileByUsername.mockResolvedValueOnce({ username: 'ann', user_status: 'DELETED', is_private: 0 });
    await expect(service.visibleProfile('ann', makeUser())).rejects.toBeInstanceOf(NotFoundException);
    users.findProfileByUsername.mockResolvedValueOnce({ username: 'ann', user_status: 'NORMAL', is_private: 1 });
    await expect(service.visibleProfile('ann', null)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('PostsService reactions', () => {
  const owner = { postId: 10, authorId: 2 };

  it('sets a reaction and logs it with before/after, in one transaction', async () => {
    const { service, posts, audit, db } = makeService();
    await service.react(makeUser({ id: 5 }), 'post', 10, owner, 'HEART');
    expect(posts.setReaction).toHaveBeenCalledWith('post', 10, 5, 'HEART');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'post_reaction.set', targetId: 2, details: { postId: 10, before: null, after: 'HEART' } }),
    );
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('removing logs a delete; reacting with the same one again does nothing', async () => {
    const { service, posts, audit } = makeService();
    posts.findReaction.mockResolvedValueOnce('LIKE');
    await service.react(makeUser(), 'comment', 20, owner, null);
    expect(posts.removeReaction).toHaveBeenCalledWith('comment', 20, 1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'comment_reaction.delete', details: { postId: 10, commentId: 20, before: 'LIKE', after: null } }),
    );
    posts.findReaction.mockResolvedValueOnce('LIKE');
    await service.react(makeUser(), 'post', 10, owner, 'LIKE');
    expect(posts.setReaction).not.toHaveBeenCalled();
  });

  it("only moderators and up delete others' reactions, and only at or below their level", async () => {
    const { service, posts } = makeService();
    await expect(
      service.deleteReactionOf(makeUser({ id: 1 }), 'post', 10, 10, { id: 2, role: 'USER' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.deleteReactionOf(makeUser({ role: 'MODERATOR' }), 'post', 10, 10, { id: 2, role: 'ADMIN' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    posts.findReaction.mockResolvedValueOnce('SAD');
    await service.deleteReactionOf(makeUser({ role: 'MODERATOR' }), 'post', 10, 10, { id: 2, role: 'USER' });
    expect(posts.removeReaction).toHaveBeenCalledWith('post', 10, 2);
  });

  it('is 404 when there is no such reaction or user', async () => {
    const { service } = makeService();
    await expect(service.deleteReactionOf(makeUser({ role: 'ADMIN' }), 'post', 10, 10, undefined)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.deleteReactionOf(makeUser({ role: 'ADMIN' }), 'post', 10, 10, { id: 2, role: 'USER' }),
    ).rejects.toThrow('Reaction not found');
  });
});

describe('PostsService.required', () => {
  it('trims and refuses blank text', () => {
    const { service } = makeService();
    expect(service.required('  hi  ', 'Title')).toBe('hi');
    expect(() => service.required('   ', 'Title')).toThrow('Title is required');
  });
});
