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

const ChangePassword = () => {
  const isExisting = false;
  return (
    <Container className="ump-login-container" width="text">
      <Stack className="ump-login-stack" justify="center">
        <Card className="ump-login-card">
          <Form>
            <Text variant="h2">Change Password</Text>
            {isExisting && (
              <TextField label="Old Password" type="password"></TextField>
            )}
            <TextField label="New Password" type="password"></TextField>
            <TextField label="Repeat Password" type="password"></TextField>
            <Button>Submit</Button>
          </Form>
        </Card>
      </Stack>
    </Container>
  );
};

export default ChangePassword;
