import { useState, type FormEvent } from "react";
import { Button, Form, FormActions, FormSubmit, TextArea, TextField } from "@rnine/ninesync";
import { createPost } from "../../modules/posts/api";
import { getErrorMessage } from "../../modules/common/helpers";

const TITLE_MAX = 200;
const BODY_MAX = 50000;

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

  const close = () => {
    setOpen(false);
    setTitle("");
    setBody("");
    setError(undefined);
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
        maxLength={TITLE_MAX}
        required
        autoFocus
      />
      <TextArea
        label="Body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={BODY_MAX}
        rows={6}
        required
      />
      <FormActions>
        <Button variant="ghost" onClick={close}>
          Cancel
        </Button>
        <FormSubmit busyLabel="Posting...">Post</FormSubmit>
      </FormActions>
    </Form>
  );
};

export default Composer;
