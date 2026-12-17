import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Form, FormSubmit, TextField } from "@rnine/ninesync";
import { useAuth } from "../../../context/auth/useAuth";
import { changePassword } from "../../../modules/auth/api";
import { getErrorMessage } from "../../../modules/common/helpers";
import {
  useTouched,
  validateExistingPassword,
  validateNewPassword,
  validateRepeat,
} from "../../../modules/common/validation";

/**
 * /settings/password (moved here from the old /change-password page). The
 * only tab TEMP users can open. On success the API ends every session of
 * the user, so they log in again.
 */
const PasswordSettings = () => {
  const navigate = useNavigate();
  const { clearUser } = useAuth();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const { show, touch } = useTouched();
  const currentError = validateExistingPassword("Old password", currentPassword);
  const newError = validateNewPassword(newPassword);
  const repeatError = validateRepeat(newPassword, repeatPassword);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      // The API ended every session of this user, so log in again.
      clearUser();
      navigate("/login", { state: { passwordChanged: true } });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Form onSubmit={handleSubmit} error={error} busy={busy}>
      <TextField
        label="Old Password"
        type="password"
        value={currentPassword}
        onChange={(e) => setCurrentPassword(e.target.value)}
        onBlur={touch("current")}
        error={show("current", currentError)}
        autoComplete="current-password"
      />
      <TextField
        label="New Password"
        type="password"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        onBlur={touch("new")}
        error={show("new", newError)}
        autoComplete="new-password"
      />
      <TextField
        label="Repeat Password"
        type="password"
        value={repeatPassword}
        onChange={(e) => setRepeatPassword(e.target.value)}
        onBlur={touch("repeat")}
        error={show("repeat", repeatError)}
        autoComplete="new-password"
      />
      <FormSubmit disabled={Boolean(currentError || newError || repeatError)}>Submit</FormSubmit>
    </Form>
  );
};

export default PasswordSettings;
