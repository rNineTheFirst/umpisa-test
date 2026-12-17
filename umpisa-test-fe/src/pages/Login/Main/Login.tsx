// import React from "react";

import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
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
import "./../Login.scss";

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, checked, refreshUser } = useAuth();
  const passwordChanged = (location.state as { passwordChanged?: boolean } | null)
    ?.passwordChanged;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // Not known yet whether someone is logged in: wait, so the form doesn't flash before a redirect.
  if (!checked) {
    return (
      <div aria-busy="true">
        <Skeleton />
      </div>
    );
  }
  // Already logged in: /login isn't for you, go to the feed.
  if (user && !busy) return <Navigate to="/" replace />;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);
    setBusy(true);
    try {
      await login(username, password);
      const user = await refreshUser();
      navigate(user?.user_status === "TEMP" ? "/settings/password" : "/");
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
              autoComplete="username"
            ></TextField>
            <TextField
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            ></TextField>
            <FormSubmit busyLabel="Logging in...">Submit</FormSubmit>
          </Form>
        </Card>
      </Stack>
    </Container>
  );
};

export default Login;
