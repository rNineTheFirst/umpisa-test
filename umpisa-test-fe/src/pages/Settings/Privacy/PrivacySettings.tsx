import { useState, type FormEvent } from "react";
import { Alert, Form, FormSubmit, Switch } from "@rnine/ninesync";
import { useAuth } from "../../../context/auth/useAuth";
import { ROOT_USERNAME, updateProfile } from "../../../modules/auth/api";
import { getErrorMessage } from "../../../modules/common/helpers";

/**
 * /settings/privacy: the private-profile switch, saved with a Save button.
 * The root account is always private: its switch is on and disabled, and the
 * API refuses too.
 */
const PrivacySettings = () => {
  const { user, refreshUser } = useAuth();
  const isRoot = user?.username === ROOT_USERNAME;
  const [isPrivate, setIsPrivate] = useState(isRoot || Boolean(user?.is_private));
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);
    setSaved(false);
    setBusy(true);
    try {
      await updateProfile({ isPrivate });
      await refreshUser();
      setSaved(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {saved && <Alert tone="success" title="Settings saved" onDismiss={() => setSaved(false)} />}
      <Form onSubmit={handleSubmit} error={error} busy={busy}>
        <Switch
          label="Private profile"
          description={isRoot ? "The root account is always private" : undefined}
          checked={isPrivate}
          disabled={isRoot}
          onChange={(e) => setIsPrivate(e.target.checked)}
        />
        <FormSubmit busyLabel="Saving...">Save</FormSubmit>
      </Form>
    </>
  );
};

export default PrivacySettings;
