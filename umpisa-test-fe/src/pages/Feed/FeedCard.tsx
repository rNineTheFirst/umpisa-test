import { Link, useNavigate } from "react-router";
import { useAuth } from "../../context/auth/useAuth";
import { getErrorMessage, plural } from "../../modules/common/helpers";
import ReactionPicker from "../../components/Reactions/ReactionPicker";
import { Avatar, Button, Text } from "@rnine/ninesync";
import { mediaUrl } from "../../modules/users/api";
import { setReaction, type FeedItem, type Reaction } from "../../modules/posts/api";
import { refreshCard } from "../../modules/posts/helpers";
import PostDate from "../../components/PostDate/PostDate";
import ShareButton from "../../components/ShareButton/ShareButton";
import "./FeedCard.scss";

/**
 * One post in the feed (and a profile's Posts tab): author (to their profile),
 * date, title (to the post), a 3-line excerpt, the reaction picker (reacting
 * needs a logged-in, non-TEMP user), comment and share counts, Share, and
 * Edit / Delete when allowed.
 */
const FeedCard = ({
  item,
  onDelete,
  onReplace,
  onShowReactors,
  onError,
}: {
  item: FeedItem;
  onDelete: (item: FeedItem) => void;
  /** Swaps in the card's newer copy (after a reaction). */
  onReplace: (next: FeedItem) => void;
  onShowReactors: () => void;
  onError: (message: string) => void;
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canReact = user !== null && user.user_status !== "TEMP";

  const react = async (reaction: Reaction | null) => {
    try {
      await setReaction({ kind: "post", id: item.id }, reaction);
      await refreshCard(item, onReplace);
    } catch (err) {
      onError(getErrorMessage(err));
    }
  };

  const profile = `/profile/${encodeURIComponent(item.author.username)}`;
  return (
    <article className="ump-feed-card">
      <header className="ump-feed-card__author">
        <Link to={profile} className="ump-feed-card__author-link">
          <Avatar
            name={item.author.displayName}
            src={item.author.hasAvatar ? mediaUrl(item.author.username, "avatar") : undefined}
            size="sm"
          />
          <span>{item.author.displayName}</span>
        </Link>
        <Text as="span" variant="body-sm" tone="muted">
          <PostDate createdAt={item.createdAt} updatedAt={item.updatedAt} />
        </Text>
      </header>
      <Link to={`/posts/${item.id}`} className="ump-feed-card__title">
        <Text variant="h3" as="h2">
          {item.title}
        </Text>
      </Link>
      <p className="ump-feed-card__excerpt">{item.excerpt}</p>
      <footer className="ump-feed-card__footer">
        <span className="ump-feed-card__stats">
          <ReactionPicker
            counts={item.reactions}
            mine={item.myReaction}
            onReact={canReact ? (r) => void react(r) : undefined}
            onShowReactors={onShowReactors}
            label="post"
          />
          <Text as="span" variant="body-sm" tone="muted">
            {plural(item.counts.comments, "comment")} · {plural(item.counts.shares, "share")}
          </Text>
        </span>
        <span className="ump-feed-card__actions">
          <ShareButton postId={item.id} />
          {item.canEdit && (
            <Button variant="ghost" size="sm" onClick={() => navigate(`/posts/${item.id}/edit`)}>
              Edit
            </Button>
          )}
          {item.canDelete && (
            <Button variant="ghost" size="sm" onClick={() => onDelete(item)}>
              Delete
            </Button>
          )}
        </span>
      </footer>
    </article>
  );
};

export default FeedCard;
