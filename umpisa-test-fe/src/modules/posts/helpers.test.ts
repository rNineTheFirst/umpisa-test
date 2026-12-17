import { describe, expect, it, vi } from "vitest";
import * as postsApi from "./api";
import type { FeedItem, PostDetail } from "./api";
import { refreshCard } from "./helpers";

const item: FeedItem = {
  id: 5,
  title: "Hello",
  excerpt: "Body",
  createdAt: "2026-12-17T00:00:00.000Z",
  updatedAt: null,
  author: { username: "ann", displayName: "Ann Lee", role: "USER", hasAvatar: false },
  counts: { reactions: 0, comments: 0, shares: 0 },
  reactions: {},
  myReaction: null,
  canEdit: false,
  canDelete: false,
};

describe("refreshCard", () => {
  it("replaces the card's reactions and counts with the post's latest", async () => {
    vi.spyOn(postsApi, "getPost").mockResolvedValue({
      status: "ok",
      post: { reactions: { LIKE: 2, HEART: 1 }, myReaction: "LIKE", counts: { comments: 4, shares: 3 } } as unknown as PostDetail,
    });
    const replace = vi.fn();
    await refreshCard(item, replace);
    expect(replace).toHaveBeenCalledWith({
      ...item,
      reactions: { LIKE: 2, HEART: 1 },
      myReaction: "LIKE",
      counts: { reactions: 3, comments: 4, shares: 3 },
    });
  });

  it("leaves the card alone when the post is gone or private", async () => {
    vi.spyOn(postsApi, "getPost").mockResolvedValue({ status: "not-found" });
    const replace = vi.fn();
    await refreshCard(item, replace);
    expect(replace).not.toHaveBeenCalled();
  });
});
