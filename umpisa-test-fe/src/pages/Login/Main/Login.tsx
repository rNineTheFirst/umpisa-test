// import React from "react";

import {
  Button,
  Card,
  Container,
  Form,
  Stack,
  Text,
  TextField,
} from "@rnine/ninesync";
import "./../Login.scss";

const Login = () => {
  return (
    <Container className="ump-login-container" width="text">
      <Stack className="ump-login-stack" justify="center">
        <Card className="ump-login-card">
          <Form>
            <Text variant="h2">Login</Text>
            <TextField label="Username"></TextField>
            <TextField label="Password" type="password"></TextField>
            <Button>Submit</Button>
          </Form>
        </Card>
      </Stack>
    </Container>
  );
};

export default Login;
