import { useLocation, useNavigate } from "react-router";
import { Banner } from "@rnine/ninesync";
import { useAuth } from "../../context/auth/useAuth";

/** Asks TEMP users to change their temporary password. Hidden on /settings/password. */
const TempBanner = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();

  if (user?.user_status !== "TEMP" || pathname === "/settings/password") return null;

  return (
    <Banner
      tone="warning"
      title="You are using a temporary password"
      action={{ label: "Change password", onClick: () => navigate("/settings/password") }}
    />
  );
};

export default TempBanner;
