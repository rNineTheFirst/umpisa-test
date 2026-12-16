import { useLocation, useNavigate } from "react-router";
import { Banner } from "@rnine/ninesync";
import { useAuth } from "../../context/auth/useAuth";

/** Asks TEMP users to change their temporary password. Hidden on /change-password. */
const TempBanner = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();

  if (user?.user_status !== "TEMP" || pathname === "/change-password") return null;

  return (
    <Banner
      tone="warning"
      title="You are using a temporary password"
      action={{ label: "Change password", onClick: () => navigate("/change-password") }}
    />
  );
};

export default TempBanner;
