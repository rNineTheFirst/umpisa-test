import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Alert, Avatar, Button, EmptyState, Skeleton, Text } from "@rnine/ninesync";
import { useAuth } from "../../context/auth/useAuth";
import { getErrorMessage, plural } from "../../modules/common/helpers";
import { mediaUrl } from "../../modules/users/api";
import {
  deletePost,
  getPost,
  recordShareVisit,
  setReaction,
  type PostResult,
  type Reaction,
  type ReactionTarget,
} from "../../modules/posts/api";
import ConfirmModal from "../../components/ConfirmModal/ConfirmModal";
import PostDate from "../../components/PostDate/PostDate";
import ReactionPicker from "../../components/Reactions/ReactionPicker";
import ReactorsModal from "../../components/Reactions/ReactorsModal";
import ShareButton from "../../components/ShareButton/ShareButton";
import Comments from "./Comments";
import "./Post.scss";

/** Share tokens this browser has already counted a visit for. */
const VISITED_KEY = "ump-share-visits";

/** Counts a visit of a shared link (?share=token), once per browser. */
function countShareVisit(token: string) {
  let visited: string[];
  try {
    visited = JSON.parse(localStorage.getItem(VISITED_KEY) ?? "[]");
  } catch {
    visited = [];
  }
  if (visited.includes(token)) return;
  localStorage.setItem(VISITED_KEY, JSON.stringify([...visited, token]));
  void recordShareVisit(token).catch(() => undefined); // a failed count doesn't block reading
}

type Loaded = { key: string; result: PostResult } | { key: string; error: string };

/**
 * /posts/:id: the post, its reactions, Share, Edit / Delete when allowed, and
 * its comments. Open to logged-out visitors; a private author's posts need a
 * login (401) and deleted ones are not found (404).
 */
const Post = () => {
  const { id: idParam = "" } = useParams();
  const id = Number(idParam);
  const [params] = useSearchParams();
  const shareToken = params.get("share");
  const { user } = useAuth();
  const navigate = useNavigate();
  const [reload, setReload] = useState(0);
  const key = `${id}|${user?.id ?? ""}|${reload}`;
  const [loaded, setLoaded] = useState<Loaded>();
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const [reactors, setReactors] = useState<ReactionTarget | null>(null);

  useEffect(() => {
    if (shareToken) countShareVisit(shareToken);
  }, [shareToken]);

  useEffect(() => {
    let current = true;
    getPost(id)
      .then((result) => current && setLoaded({ key, result }))
      .catch((err) => current && setLoaded({ key, error: getErrorMessage(err) }));
    return () => {
      current = false;
    };
  }, [id, key]);

  if (!Number.isInteger(id) || id <= 0) return <EmptyState title="Post not found" />;
  // Keep showing the post while it reloads after a reaction or comment.
  if (!loaded || (loaded.key.split("|")[0] !== String(id))) {
    return (
      <div aria-busy="true">
        <Skeleton />
      </div>
    );
  }
  if ("error" in loaded) return <Alert tone="danger" title={loaded.error} />;
  if (loaded.result.status === "private") {
    return (
      <EmptyState
        title="This post is private"
        description="Log in to see it"
        action={<Button onClick={() => navigate("/login")}>Log in</Button>}
      />
    );
  }
  if (loaded.result.status === "not-found") return <EmptyState title="Post not found" />;

  const post = loaded.result.post;
  const canWrite = user !== null && user.user_status !== "TEMP";
  const refresh = () => setReload((n) => n + 1);

  const react = async (reaction: Reaction | null) => {
    try {
      await setReaction({ kind: "post", id: post.id }, reaction);
      refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const confirmDelete = async () => {
    setDeleting(false);
    try {
      await deletePost(post.id);
      navigate("/");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <article className="ump-post">
      {error && <Alert tone="danger" title={error} onDismiss={() => setError(undefined)} />}
      <header className="ump-post__head">
        <Link to={`/profile/${encodeURIComponent(post.author.username)}`} className="ump-post__author">
          <Avatar
            name={post.author.displayName}
            src={post.author.hasAvatar ? mediaUrl(post.author.username, "avatar") : undefined}
            size="md"
          />
          <span>{post.author.displayName}</span>
        </Link>
        <Text as="span" variant="body-sm" tone="muted">
          <PostDate createdAt={post.createdAt} updatedAt={post.updatedAt} />
        </Text>
      </header>
      <Text variant="h1">{post.title}</Text>
      <div className="ump-post__body">{post.body}</div>
      <footer className="ump-post__footer">
        <ReactionPicker
          counts={post.reactions}
          mine={post.myReaction}
          onReact={canWrite ? (r) => void react(r) : undefined}
          onShowReactors={() => setReactors({ kind: "post", id: post.id })}
          label="post"
        />
        <Text as="span" variant="body-sm" tone="muted">
          {plural(post.counts.shares, "share")}
        </Text>
        <span className="ump-post__actions">
          <ShareButton postId={post.id} onShared={refresh} />
          {post.canEdit && (
            <Button variant="ghost" size="sm" onClick={() => navigate(`/posts/${post.id}/edit`)}>
              Edit
            </Button>
          )}
          {post.canDelete && (
            <Button variant="ghost" size="sm" onClick={() => setDeleting(true)}>
              Delete
            </Button>
          )}
        </span>
      </footer>
      <Comments postId={post.id} canWrite={canWrite} onCountChange={refresh} />
      <ConfirmModal
        isOpen={deleting}
        title="Delete post?"
        message="Are you sure you want to delete this post?"
        confirmLabel="Delete"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(false)}
      />
      <ReactorsModal target={reactors} onClose={() => setReactors(null)} onChanged={refresh} />
    </article>
  );
};

export default Post;
