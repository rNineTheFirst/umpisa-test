import { useNavigate } from "react-router";
import { Button, EmptyState } from "@rnine/ninesync";

/** Any address no route matches, inside the main layout. */
const NotFound = () => {
  const navigate = useNavigate();
  return (
    <EmptyState
      title="Page not found"
      description="This address doesn't lead anywhere."
      action={<Button onClick={() => navigate("/")}>Back to the feed</Button>}
    />
  );
};

export default NotFound;
