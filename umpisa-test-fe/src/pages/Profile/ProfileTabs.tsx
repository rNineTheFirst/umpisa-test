import { useCallback } from "react";
import { Link } from "react-router";
import { Tabs, Text } from "@rnine/ninesync";
import {
  REACTIONS,
  getUserComments,
  getUserPosts,
  getUserReactions,
  type UserComment,
  type UserReaction,
} from "../../modules/posts/api";
import InfiniteList from "../../components/InfiniteList/InfiniteList";
import PostDate from "../../components/PostDate/PostDate";
import FeedList from "../Feed/FeedList";

/** What every tab says while it has nothing. */
const EMPTY = "Nope, nothing is here... yet.";

/**
 * A profile's Posts, Comments and Reactions, newest first, each a virtualized
 * infinite list. The API leaves out comments and reactions on posts this
 * viewer couldn't open.
 */
const ProfileTabs = ({ username, viewerKey }: { username: string; viewerKey: string }) => {
  const loadPosts = useCallback((offset: number, asOf?: string) => getUserPosts(username, offset, asOf), [username]);
  const loadComments = useCallback((offset: number) => getUserComments(username, offset), [username]);
  const loadReactions = useCallback((offset: number) => getUserReactions(username, offset), [username]);
  const key = `${username}|${viewerKey}`;

  return (
    <Tabs
      className="ump-profile-tabs"
      label="Profile activity"
      items={[
        { id: "posts", label: "Posts", content: <FeedList key={key} load={loadPosts} emptyTitle={EMPTY} /> },
        {
          id: "comments",
          label: "Comments",
          content: (
            <InfiniteList
              key={key}
              load={loadComments}
              getKey={(item: UserComment) => item.id}
              emptyTitle={EMPTY}
              renderItem={(item) => <CommentRow item={item} />}
            />
          ),
        },
        {
          id: "reactions",
          label: "Reactions",
          content: (
            <InfiniteList
              key={key}
              load={loadReactions}
              getKey={(item: UserReaction) => `${item.kind}-${item.commentId ?? item.post.id}`}
              emptyTitle={EMPTY}
              estimateSize={60}
              renderItem={(item) => <ReactionRow item={item} />}
            />
          ),
        },
      ]}
    />
  );
};

/** A comment (3-line clamp), its date, and the post it's on. */
const CommentRow = ({ item }: { item: UserComment }) => (
  <article className="ump-profile-row">
    <p className="ump-profile-row__clamp">{item.body}</p>
    <Text as="p" variant="body-sm" tone="muted">
      <PostDate createdAt={item.createdAt} updatedAt={item.updatedAt} /> · on{" "}
      <Link to={`/posts/${item.post.id}`}>{item.post.title}</Link>
    </Text>
  </article>
);

/** The emoji, what it's on, and when. */
const ReactionRow = ({ item }: { item: UserReaction }) => {
  const reaction = REACTIONS.find((r) => r.id === item.reaction);
  return (
    <article className="ump-profile-row ump-profile-row--reaction">
      <span className="ump-profile-row__emoji" role="img" aria-label={reaction?.label}>
        {reaction?.emoji}
      </span>
      <Text as="p">
        Reacted to {item.kind === "comment" ? "a comment on " : ""}
        <Link to={`/posts/${item.post.id}`}>{item.post.title}</Link>
        <Text as="span" variant="body-sm" tone="muted">
          {" · "}
          <PostDate createdAt={item.createdAt} />
        </Text>
      </Text>
    </article>
  );
};

export default ProfileTabs;
