import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { Alert, Button, EmptyState, Form, FormActions, FormSubmit, Skeleton, Text, TextArea, TextField } from "@rnine/ninesync";
import { getErrorMessage } from "../../modules/common/helpers";
import { LIMITS, useTouched, validateRequired } from "../../modules/common/validation";
import { getPost, updatePost, type PostDetail } from "../../modules/posts/api";

/** /posts/:id/edit: the author changes the title and body (logged-in users only, through RequireAuth). */
const EditPost = () => {
  const { id: idParam = "" } = useParams();
  const id = Number(idParam);
  const navigate = useNavigate();
  const [post, setPost] = useState<PostDetail | null>();
  const [loadError, setLoadError] = useState<string>();

  useEffect(() => {
    let current = true;
    getPost(id)
      .then((result) => current && setPost(result.status === "ok" ? result.post : null))
      .catch((err) => current && setLoadError(getErrorMessage(err)));
    return () => {
      current = false;
    };
  }, [id]);

  if (loadError) return <Alert tone="danger" title={loadError} />;
  if (post === undefined) return <Skeleton />;
  if (post === null) return <EmptyState title="Post not found" />;
  if (!post.canEdit) return <EmptyState title="You can only edit your own posts" />;
  return <EditForm post={post} onDone={() => navigate(`/posts/${post.id}`)} />;
};

const EditForm = ({ post, onDone }: { post: PostDetail; onDone: () => void }) => {
  const [title, setTitle] = useState(post.title);
  const [body, setBody] = useState(post.body);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const { show, touch } = useTouched();
  const titleError = validateRequired("Title", title, LIMITS.postTitle);
  const bodyError = validateRequired("Body", body, LIMITS.postBody);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);
    setBusy(true);
    try {
      await updatePost(post.id, { title, body });
      onDone();
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <>
      <Text variant="h1">Edit post</Text>
      <Form onSubmit={handleSubmit} error={error} busy={busy}>
        <TextField
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={touch("title")}
          error={show("title", titleError)}
          maxLength={LIMITS.postTitle}
          required
        />
        <TextArea
          label="Body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onBlur={touch("body")}
          error={show("body", bodyError)}
          maxLength={LIMITS.postBody}
          rows={14}
          required
        />
        <FormActions>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <FormSubmit busyLabel="Saving..." disabled={Boolean(titleError || bodyError)}>
            Save
          </FormSubmit>
        </FormActions>
      </Form>
    </>
  );
};

export default EditPost;
