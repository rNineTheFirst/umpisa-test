import { useState, type FormEvent } from "react";
import { Button, Form, FormActions, FormSubmit, TextArea, TextField } from "@rnine/ninesync";
import { createPost } from "../../modules/posts/api";
import { getErrorMessage } from "../../modules/common/helpers";
import { LIMITS, useTouched, validateRequired } from "../../modules/common/validation";

const TITLE_MAX = LIMITS.postTitle;
const BODY_MAX = LIMITS.postBody;

/**
 * Writing a post, above the feed's tabs: one "Write a post…" field that
 * expands into Title, Body and Post / Cancel. Shown to logged-in, non-TEMP users.
 */
const Composer = ({ onPosted }: { onPosted: (id: number) => void }) => {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const { show, touch, reset } = useTouched();
  const titleError = validateRequired("Title", title, TITLE_MAX);
  const bodyError = validateRequired("Body", body, BODY_MAX);

  const close = () => {
    setOpen(false);
    setTitle("");
    setBody("");
    setError(undefined);
    reset();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);
    setBusy(true);
    try {
      const id = await createPost(title, body);
      close();
      onPosted(id);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <TextField
        label="Write a post"
        hideLabel
        placeholder="Write a post…"
        readOnly
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
      />
    );
  }

  return (
    <Form onSubmit={handleSubmit} error={error} busy={busy}>
      <TextField
        label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={touch("title")}
        error={show("title", titleError)}
        maxLength={TITLE_MAX}
        required
        autoFocus
      />
      <TextArea
        label="Body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onBlur={touch("body")}
        error={show("body", bodyError)}
        maxLength={BODY_MAX}
        rows={6}
        required
      />
      <FormActions>
        <Button variant="ghost" onClick={close}>
          Cancel
        </Button>
        <FormSubmit busyLabel="Posting..." disabled={Boolean(titleError || bodyError)}>
          Post
        </FormSubmit>
      </FormActions>
    </Form>
  );
};

export default Composer;
