// import React from "react";

import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Card, Container, Form, FormSubmit, Stack, Text, TextField } from "@rnine/ninesync";
import { useAuth } from "../../../context/auth/useAuth";
import { changePassword } from "../../../modules/auth/api";
import { getErrorMessage } from "../../../modules/common/helpers";
import "./../Login.scss";

const ChangePassword = () => {
  const navigate = useNavigate();
  const { clearUser } = useAuth();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newPassword !== repeatPassword) {
      setError("Passwords do not match");
      return;
    }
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
    <Container className="ump-login-container" width="text">
      <Stack className="ump-login-stack" justify="center">
        <Card className="ump-login-card">
          <Form onSubmit={handleSubmit} error={error} busy={busy}>
            <Text variant="h2">Change Password</Text>
            <TextField
              label="Old Password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            ></TextField>
            <TextField
              label="New Password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            ></TextField>
            <TextField
              label="Repeat Password"
              type="password"
              value={repeatPassword}
              onChange={(e) => setRepeatPassword(e.target.value)}
              autoComplete="new-password"
            ></TextField>
            <FormSubmit>Submit</FormSubmit>
          </Form>
        </Card>
      </Stack>
    </Container>
  );
};

export default ChangePassword;
