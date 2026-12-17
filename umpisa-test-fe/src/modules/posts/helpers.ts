import { getPost, type FeedItem } from "./api";

/** Reloads a card's reactions and counts from GET /api/posts/:id. */
export async function refreshCard(item: FeedItem, replace: (next: FeedItem) => void) {
  const result = await getPost(item.id);
  if (result.status !== "ok") return;
  const { post } = result;
  replace({
    ...item,
    reactions: post.reactions,
    myReaction: post.myReaction,
    counts: {
      reactions: Object.values(post.reactions).reduce((sum, n) => sum + (n ?? 0), 0),
      comments: post.counts.comments,
      shares: post.counts.shares,
    },
  });
}
