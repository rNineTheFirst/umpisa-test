// import React from "react";

import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router";
import {
  Alert,
  Card,
  Container,
  Divider,
  Form,
  FormSubmit,
  Skeleton,
  Stack,
  Text,
  TextField,
} from "@rnine/ninesync";
import { useAuth } from "../../../context/auth/useAuth";
import { login } from "../../../modules/auth/api";
import { getErrorMessage } from "../../../modules/common/helpers";
import { LIMITS, useTouched, validateExistingPassword, validateUsername } from "../../../modules/common/validation";
import "./../Login.scss";

const Login = () => {
  const location = useLocation();
  const { user, checked, refreshUser } = useAuth();
  const passwordChanged = (location.state as { passwordChanged?: boolean } | null)
    ?.passwordChanged;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const { show, touch } = useTouched();
  const usernameError = validateUsername(username);
  const passwordError = validateExistingPassword("Password", password);

  // Not known yet whether someone is logged in: wait, so the form doesn't flash before a redirect.
  if (!checked) {
    return (
      <div aria-busy="true">
        <Skeleton />
      </div>
    );
  }
  // Logged in (already, or just now after submitting): /login isn't for you. The one redirect:
  // a TEMP account must set its own password first, everyone else goes to the feed.
  if (user) return <Navigate to={user.user_status === "TEMP" ? "/settings/password" : "/"} replace />;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);
    setBusy(true);
    try {
      await login(username, password);
      await refreshUser();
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
            <Text variant="h2">Login</Text>
            <Divider />
            {passwordChanged && (
              <Alert tone="success" title="Password changed. Log in with your new password." />
            )}
            <TextField
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onBlur={touch("username")}
              error={show("username", usernameError)}
              maxLength={LIMITS.username}
              autoComplete="username"
            ></TextField>
            <TextField
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={touch("password")}
              error={show("password", passwordError)}
              autoComplete="current-password"
            ></TextField>
            <FormSubmit busyLabel="Logging in..." disabled={Boolean(usernameError || passwordError)}>
              Submit
            </FormSubmit>
          </Form>
          <Text variant="body-sm" tone="muted">
            <Link to="/">Back to the feed</Link>
          </Text>
        </Card>
      </Stack>
    </Container>
  );
};

export default Login;
