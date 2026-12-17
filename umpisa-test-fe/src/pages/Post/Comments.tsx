import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Alert, Avatar, Button, Form, FormActions, FormSubmit, Skeleton, Text, TextArea } from "@rnine/ninesync";
import { getErrorMessage } from "../../modules/common/helpers";
import { LIMITS, useTouched, validateRequired } from "../../modules/common/validation";
import { mediaUrl } from "../../modules/users/api";
import {
  createComment,
  deleteComment,
  getComments,
  setReaction,
  updateComment,
  type CommentItem,
  type Reaction,
  type ReactionTarget,
} from "../../modules/posts/api";
import ConfirmModal from "../../components/ConfirmModal/ConfirmModal";
import PostDate from "../../components/PostDate/PostDate";
import ReactionPicker from "../../components/Reactions/ReactionPicker";
import ReactorsModal from "../../components/Reactions/ReactorsModal";

const COMMENT_MAX = LIMITS.comment;

/**
 * A post's comments: a form to add one (logged-in, non-TEMP), the list oldest
 * first, 20 at a time with Load more, and per comment its reactions, inline
 * Edit and Delete (asks first) when allowed.
 */
const Comments = ({ postId, canWrite, onCountChange }: { postId: number; canWrite: boolean; onCountChange: () => void }) => {
  const [items, setItems] = useState<CommentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const { show, touch, reset } = useTouched();
  const bodyError = validateRequired("Comment", body, COMMENT_MAX);
  const [deleting, setDeleting] = useState<CommentItem | null>(null);
  const [reactors, setReactors] = useState<ReactionTarget | null>(null);

  /** Loads comments from `offset`; offset 0 replaces the list (after a change). */
  const load = useCallback(
    async (offset: number) => {
      setLoading(true);
      try {
        const page = await getComments(postId, offset);
        setItems((current) => (offset === 0 ? page.items : [...current, ...page.items]));
        setTotal(page.total);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [postId],
  );

  useEffect(() => {
    let current = true;
    getComments(postId, 0)
      .then((page) => {
        if (!current) return;
        setItems(page.items);
        setTotal(page.total);
      })
      .catch((err) => current && setError(getErrorMessage(err)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [postId]);

  /** Reloads every comment shown so far, keeping the list's length. */
  const refresh = async () => {
    const shown = items.length;
    const pages: CommentItem[] = [];
    try {
      do {
        const page = await getComments(postId, pages.length);
        pages.push(...page.items);
        setTotal(page.total);
        if (page.items.length === 0) break;
      } while (pages.length < shown);
      setItems(pages);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await createComment(postId, body);
      setBody("");
      reset();
      onCountChange();
      // Show the whole list up to the new comment (it's the last one, oldest first).
      const all: CommentItem[] = [];
      let page;
      do {
        page = await getComments(postId, all.length);
        all.push(...page.items);
      } while (page.items.length > 0 && all.length < page.total);
      setItems(all);
      setTotal(page.total);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    const item = deleting;
    setDeleting(null);
    if (!item) return;
    try {
      await deleteComment(item.id);
      setItems((current) => current.filter((c) => c.id !== item.id));
      setTotal((n) => n - 1);
      onCountChange();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <section className="ump-comments" aria-label="Comments">
      <Text variant="h3" as="h2">
        Comments ({total})
      </Text>
      {error && <Alert tone="danger" title={error} onDismiss={() => setError(undefined)} />}
      {canWrite && (
        <Form onSubmit={add} busy={busy}>
          <TextArea
            label="Add a comment"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onBlur={touch("body")}
            error={show("body", bodyError)}
            maxLength={COMMENT_MAX}
            rows={3}
            required
          />
          <FormSubmit busyLabel="Posting..." disabled={Boolean(bodyError)}>
            Comment
          </FormSubmit>
        </Form>
      )}
      <ul className="ump-comments__list">
        {items.map((item) => (
          <CommentRow
            key={item.id}
            item={item}
            canWrite={canWrite}
            onChanged={() => void refresh()}
            onDelete={() => setDeleting(item)}
            onShowReactors={() => setReactors({ kind: "comment", id: item.id })}
            onError={setError}
          />
        ))}
      </ul>
      {loading && <Skeleton />}
      {!loading && items.length < total && (
        <Button variant="outline" onClick={() => void load(items.length)}>
          Load more
        </Button>
      )}
      <ConfirmModal
        isOpen={deleting !== null}
        title="Delete comment?"
        message="Are you sure you want to delete this comment?"
        confirmLabel="Delete"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
      <ReactorsModal target={reactors} onClose={() => setReactors(null)} onChanged={() => void refresh()} />
    </section>
  );
};

/** One comment, with inline editing. */
const CommentRow = ({
  item,
  canWrite,
  onChanged,
  onDelete,
  onShowReactors,
  onError,
}: {
  item: CommentItem;
  canWrite: boolean;
  onChanged: () => void;
  onDelete: () => void;
  onShowReactors: () => void;
  onError: (message: string) => void;
}) => {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.body);
  const [busy, setBusy] = useState(false);
  const { show, touch, reset } = useTouched();
  const textError = validateRequired("Comment", text, COMMENT_MAX);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    try {
      await updateComment(item.id, text);
      setEditing(false);
      onChanged();
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const react = async (reaction: Reaction | null) => {
    try {
      await setReaction({ kind: "comment", id: item.id }, reaction);
      onChanged();
    } catch (err) {
      onError(getErrorMessage(err));
    }
  };

  return (
    <li className="ump-comment">
      <header className="ump-comment__head">
        <Link to={`/profile/${encodeURIComponent(item.author.username)}`} className="ump-comment__author">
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
      {editing ? (
        <Form onSubmit={save} busy={busy}>
          <TextArea
            label="Edit comment"
            hideLabel
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={touch("text")}
            error={show("text", textError)}
            maxLength={COMMENT_MAX}
            rows={3}
            required
          />
          <FormActions>
            <Button
              variant="ghost"
              onClick={() => {
                setEditing(false);
                setText(item.body);
                reset();
              }}
            >
              Cancel
            </Button>
            <FormSubmit busyLabel="Saving..." disabled={Boolean(textError)}>
              Save
            </FormSubmit>
          </FormActions>
        </Form>
      ) : (
        <p className="ump-comment__body">{item.body}</p>
      )}
      <footer className="ump-comment__footer">
        <ReactionPicker
          counts={item.reactions}
          mine={item.myReaction}
          onReact={canWrite ? (r) => void react(r) : undefined}
          onShowReactors={onShowReactors}
          label="comment"
        />
        {!editing && item.canEdit && (
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
        {item.canDelete && (
          <Button variant="ghost" size="sm" onClick={onDelete}>
            Delete
          </Button>
        )}
      </footer>
    </li>
  );
};

export default Comments;
