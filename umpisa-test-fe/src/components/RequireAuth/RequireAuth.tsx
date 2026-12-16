import { Navigate, Outlet } from "react-router";
import { Skeleton } from "@rnine/ninesync";
import { useAuth } from "../../context/auth/useAuth";

/**
 * Guards the routes inside it: logged-out users are redirected to the feed.
 * Waits for the first GET /api/auth/me, so a logged-in user who reloads isn't
 * sent away before the answer comes back.
 */
const RequireAuth = () => {
  const { user, checked } = useAuth();

  if (!checked) {
    return (
      <div aria-busy="true">
        <Skeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;
  return <Outlet />;
};

export default RequireAuth;
