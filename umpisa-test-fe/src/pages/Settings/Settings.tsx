import { Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { Tabs, Text } from "@rnine/ninesync";
import { useAuth } from "../../context/auth/useAuth";
import { canSeeDashboard, firstSettingsPath, isTemp } from "./access";

/**
 * /settings (logged-in users only, through RequireAuth): tabs, each its own
 * sub-path. TEMP users can only open Password; the others are disabled.
 * Dashboard is hidden for USER accounts.
 */
const Settings = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (!user) return null; // RequireAuth already sent logged-out visitors away

  const temp = isTemp(user);
  const tabs = [
    { id: "profile", label: "Profile", disabled: temp },
    { id: "privacy", label: "Privacy", disabled: temp },
    { id: "password", label: "Password", disabled: false },
    ...(canSeeDashboard(user) ? [{ id: "dashboard", label: "Dashboard", disabled: temp }] : []),
  ];
  const active = pathname.split("/")[2];
  const current = tabs.find((tab) => tab.id === active);

  // /settings itself, an unknown tab, or one this user can't open.
  if (!current || current.disabled) return <Navigate to={firstSettingsPath(user)} replace />;

  return (
    <>
      <Text variant="h1">Settings</Text>
      <Tabs
        label="Settings"
        value={current.id}
        onChange={(id) => navigate(`/settings/${id}`)}
        items={tabs.map((tab) => ({ ...tab, content: tab.id === current.id ? <Outlet /> : null }))}
      />
    </>
  );
};

export default Settings;
