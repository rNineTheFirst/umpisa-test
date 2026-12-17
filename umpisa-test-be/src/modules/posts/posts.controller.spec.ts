import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { UsersRepository } from '../auth/users.repository.js';
import { as, makeUser } from '../../../test/unit-helpers.js';
import { contentRow, makeService } from '../../../test/posts-helpers.js';
import { PostsController } from './posts.controller.js';

const TREND_ENV: Record<string, string> = {
  API_TREND_W_LIKES: '1',
  API_TREND_W_COMMENTS: '2',
  API_TREND_W_SHARES: '3',
  API_TREND_GRAVITY: '1.8',
};

function setup(env = TREND_ENV) {
  const { service, posts, audit, db, users: profileUsers } = makeService();
  const users = { findRole: vi.fn() };
  const config = { getOrThrow: vi.fn((key: string) => env[key]) };
  const controller = new PostsController(service, as<UsersRepository>(users), as<ConfigService>(config));
  return { controller, posts, audit, db, users, profileUsers };
}

describe('PostsController setup', () => {
  it('refuses to start with a trend weight that is not a number', () => {
    expect(() => setup({ ...TREND_ENV, API_TREND_GRAVITY: 'steep' })).toThrow('API_TREND_GRAVITY must be a number');
  });
});

describe('PostsController.feed', () => {
  it('defaults to trending, includes private posts only for logged-in viewers, and uses the weights', async () => {
    const { controller, posts } = setup();
    await controller.feed(null, {});
    expect(posts.feed).toHaveBeenLastCalledWith('trending', false, expect.any(Date), 0, 20, {
      likes: 1,
      comments: 2,
      shares: 3,
      gravity: 1.8,
    });
    await controller.feed(makeUser(), { sort: 'newest', offset: '40' });
    expect(posts.feed).toHaveBeenLastCalledWith('newest', true, expect.any(Date), 40, 20, expect.anything());
  });

  it('keeps the first page time (asOf) so later pages stay stable', async () => {
    const { controller, posts } = setup();
    const asOf = '2026-12-17T03:00:00.000Z';
    const result = await controller.feed(null, { asOf });
    expect(result.asOf).toBe(asOf);
    expect(posts.feed).toHaveBeenCalledWith('trending', false, new Date(asOf), 0, 20, expect.anything());
  });

  it("maps rows to items with counts, the viewer's reaction and what they may do", async () => {
    const { controller, posts } = setup();
    posts.feed.mockResolvedValue([
      contentRow({ id: 10, excerpt: 'Body', reactions: 3, comments: 2, copies: 1, visits: 4 }),
    ] as never);
    posts.reactionCounts.mockResolvedValue(new Map([[10, { LIKE: 3 }]]));
    posts.myReactions.mockResolvedValue(new Map([[10, 'LIKE']]));
    const { items } = await controller.feed(makeUser({ id: 2 }), {});
    expect(items[0]).toMatchObject({
      id: 10,
      author: { username: 'ann', displayName: 'Ann Lee' },
      counts: { reactions: 3, comments: 2, shares: 5 },
      reactions: { LIKE: 3 },
      myReaction: 'LIKE',
      canEdit: true,
      canDelete: true,
    });
  });
});

describe('PostsController writing', () => {
  it('creates a post with trimmed text and logs it, in one transaction', async () => {
    const { controller, posts, audit, db } = setup();
    await expect(controller.create(makeUser({ id: 4 }), { title: ' Hi ', body: ' Text ' })).resolves.toEqual({ id: 99 });
    expect(posts.createPost).toHaveBeenCalledWith(4, 'Hi', 'Text');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'post.create', details: { postId: 99, after: { title: 'Hi' } } }));
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('needs a logged-in, non-TEMP user and a title and body', async () => {
    const { controller } = setup();
    await expect(controller.create(null, { title: 'a', body: 'b' })).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.create(makeUser({ user_status: 'TEMP' }), { title: 'a', body: 'b' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(controller.create(makeUser(), { title: '  ', body: 'b' })).rejects.toThrow('Title is required');
  });

  it("edits only your own post, logs only changed fields, and refuses others' posts", async () => {
    const { controller, posts, audit } = setup();
    await controller.update(makeUser({ id: 2 }), 10, { title: 'New', body: 'Body' });
    expect(posts.updatePost).toHaveBeenCalledWith(10, { title: 'New', body: 'Body' });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'post.update', details: { postId: 10, before: { title: 'Title' }, after: { title: 'New' } } }),
    );
    await expect(controller.update(makeUser({ id: 3, role: 'ROOT' }), 10, { title: 'x' })).rejects.toThrow(
      'You can only edit your own posts',
    );
    await expect(controller.update(makeUser({ id: 2 }), 10, {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deletes by role: moderators can delete a user post, users cannot delete others', async () => {
    const { controller, posts } = setup();
    await expect(controller.remove(makeUser({ id: 3 }), 10)).rejects.toThrow("can't delete this post");
    await controller.remove(makeUser({ id: 3, role: 'MODERATOR' }), 10);
    expect(posts.softDeletePost).toHaveBeenCalledWith(10);
  });
});

describe('PostsController shares', () => {
  it('lets anyone share a visible post, with a 22-character token, and logs it (no actor when logged out)', async () => {
    const { controller, posts, audit } = setup();
    const { token } = await controller.share(null, 10);
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(posts.createShare).toHaveBeenCalledWith(token, 10, null);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ actor: null, action: 'share.create' }));
  });

  it('counts a visit only for a known token whose post is still visible', async () => {
    const { controller, posts } = setup();
    posts.findShare.mockResolvedValueOnce(undefined);
    await expect(controller.visit(null, { token: 'x'.repeat(22) })).rejects.toBeInstanceOf(NotFoundException);
    posts.findShare.mockResolvedValueOnce({ post_id: 10 });
    posts.findPost.mockResolvedValueOnce(contentRow({ deleted_at: new Date() }));
    await expect(controller.visit(null, { token: 'x'.repeat(22) })).rejects.toBeInstanceOf(NotFoundException);
    posts.findShare.mockResolvedValueOnce({ post_id: 10 });
    await controller.visit(null, { token: 'y'.repeat(22) });
    expect(posts.addShareVisit).toHaveBeenCalledWith('y'.repeat(22));
  });
});
